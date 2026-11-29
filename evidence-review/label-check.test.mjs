import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLayout, guardSweep, labelQuestion, labelQuestions, leakGate, parseLabelAnswer, resolveLayoutSlot } from "./layout-read.mjs";

const word = (text, x = 0) => ({ text, confidence: 95, bbox: { x0: x, y0: 0, x1: x + 50, y1: 20 } });
const line = (...texts) => texts.map((text, index) => word(text, index * 60));
const page = rows => buildLayout(rows.map(row => line(...row)));
const ocr = { references: 0, candidate: null };

test("an unfamiliar approval label becomes a question holding only its form words", () => {
  const layout = page([["Insurer", "clearance", "no.:", "DEMO-PA-240817"], ["Consent", "form", "no.:", "CF-48213"], ["Invoice", "no.:", "INV-55120"]]);
  const questions = labelQuestions(layout, ocr);
  assert.deepEqual(questions.sort(), ["consent form no", "insurer clearance no"]);
  for (const label of questions) {
    assert.equal(leakGate(labelQuestion(label), layout).ok, true);
    assert.doesNotMatch(labelQuestion(label), /DEMO-PA|CF-48213|INV-55120/);
  }
});

test("only a label the model confirms, on its own, can be shown; the model's pick alone is not enough", () => {
  const layout = page([["Insurer", "clearance", "no.:", "DEMO-PA-240817"], ["Consent", "form", "no.:", "CF-48213"]]);
  const consent = layout.slots.find(slot => slot.value === "CF-48213").id;
  // The pick says the consent form, the label check says the clearance: the clearance is shown.
  const shown = resolveLayoutSlot(JSON.stringify({ slot: consent }), layout, ocr, { "insurer clearance no": "A", "consent form no": "B" });
  assert.equal(shown.status, "review");
  assert.equal(shown.semantic, true);
  assert.equal(shown.candidate.reference, "DEMO-PA-240817");
  // No label confirmed: held. Both confirmed: held as a conflict. No label check at all: held.
  assert.equal(resolveLayoutSlot('{"slot":"NONE"}', layout, ocr, { "insurer clearance no": "B", "consent form no": "B" }).candidate, null);
  assert.equal(resolveLayoutSlot('{"slot":"NONE"}', layout, ocr, { "insurer clearance no": "A", "consent form no": "A" }).status, "conflict");
  assert.equal(resolveLayoutSlot(JSON.stringify({ slot: consent }), layout, ocr).candidate, null);
});

test("hospital, claim and public non-payer formats are never asked about, and known labels skip the check", () => {
  assert.deepEqual(labelQuestions(page([["Hospital", "clearance", "no.:", "FAC-12345"], ["Facility:", "FID-22-123456-1"]]), ocr), []);
  assert.deepEqual(labelQuestions(page([["Preauthorization", "reference:", "DEMO-PA-240817"], ["Consent", "form", "no.:", "CF-48213"]]), ocr), []);
});

test("original and revised approvals with unfamiliar wording are a conflict before any question", () => {
  const layout = page([["Original", "insurer", "clearance", "no.:", "DEMO-PA-240817"], ["Revised", "insurer", "clearance", "no.:", "PA-555123"]]);
  const all = Object.fromEntries(labelQuestions(layout, ocr).map(label => [label, "A"]));
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', layout, ocr, all).status, "conflict");
});

test("the sweep counts every answer the label check could give", () => {
  const layout = page([["Consent", "form", "no.:", "CF-48213"], ["Invoice", "no.:", "INV-55120"]]);
  assert.equal(guardSweep(layout, ocr, null).wrongShown > 0, true);
  assert.equal(parseLabelAnswer('{"answer":"A"}'), "A");
  assert.equal(parseLabelAnswer("b"), "B");
  assert.equal(parseLabelAnswer("maybe"), null);
});

test("a label with a word the vocabulary dropped is never asked about or shown", () => {
  const layout = page([["Bed", "booking", "confirmation", "no.:", "BB-48213"]]);
  assert.deepEqual(labelQuestions(layout, ocr), []);
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', layout, ocr, { "bed confirmation no": "A" }).candidate, null);
});

test("a single 'original' or 'revised' approval label holds the page: its partner may not have been read", () => {
  const layout = page([["Original", "insurer", "clearance", "no.:", "DEMO-PA-240817"], ["Invoice", "no.:", "INV-55120"]]);
  assert.deepEqual(labelQuestions(layout, ocr), []);
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', layout, ocr, { "original insurer clearance no": "A" }).status, "conflict");
});

test("both questions must say A, and neither question holds an identifier", async () => {
  const { labelVerdict, LABEL_QUESTION_KINDS } = await import("./layout-read.mjs");
  assert.deepEqual([...LABEL_QUESTION_KINDS], ["what", "what-swapped", "issuer", "issuer-swapped"]);
  const { normalizeLabelAnswer } = await import("./layout-read.mjs");
  assert.equal(normalizeLabelAnswer("what-swapped", "B"), "A");
  assert.equal(normalizeLabelAnswer("issuer", "A"), "A");
  assert.equal(normalizeLabelAnswer("issuer-swapped", "A"), "B");
  assert.equal(normalizeLabelAnswer("what", "maybe"), null);
  assert.match(labelQuestion("x", "what-swapped"), /A: something else/);
  assert.equal(labelVerdict(["A", "A"]), "A");
  assert.equal(labelVerdict(["A", "B"]), "B");
  assert.equal(labelVerdict(["A", null]), "B");
  assert.equal(labelVerdict([]), "B");
  const layout = page([["Insurer", "clearance", "no.:", "DEMO-PA-240817"]]);
  for (const kind of LABEL_QUESTION_KINDS) assert.equal(leakGate(labelQuestion("insurer clearance no", kind), layout).ok, true);
  assert.match(labelQuestion("insurer clearance no", "issuer"), /Who issued that number/);
});

test("a mixed code that an enlarged second read disagrees with is held", () => {
  const layout = page([["Preauthorization", "reference:", "8VDUSKMQZT"]]);
  const zoomOk = { ...ocr, zoom: { "8VDUSKMQZT": ["8VDUSKMQZT", "8VDUSKMQZT"] } };
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', layout, zoomOk).status, "review");
  const zoomDisagrees = { ...ocr, zoom: { "8VDUSKMQZT": ["8VDUBKMQZT", "8VDUSKMQZT"] } };
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', layout, zoomDisagrees).status, "disagreement");
});

test("the same payer label printed twice holds the page, even when only one value was read", () => {
  const twice = page([["Payer", "clearance", "ref:", "DEMO-PA-240817"], ["Payer", "clearance", "ref:", "pending"]]);
  const verdicts = { "payer clearance ref": "A" };
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', twice, ocr, verdicts).status, "conflict");
  const known = page([["Preauthorization", "reference:", "DEMO-PA-240817"], ["Preauthorization", "reference:", "see", "letter"]]);
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', known, ocr).status, "conflict");
  const once = page([["Preauthorization", "reference:", "DEMO-PA-240817"], ["Invoice", "no.:", "INV-55120"]]);
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', once, ocr).status, "review");
});

test("a zoomed read must match the value exactly, not just contain it", () => {
  const layout = page([["Preauthorization", "reference:", "QKCNBNLD9"]]);
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', layout, { ...ocr, zoom: { QKCNBNLD9: ["QKCNBNLD9YJ", "QKCNBNLD9"] } }).status, "disagreement");
  assert.equal(resolveLayoutSlot('{"slot":"ID-1"}', layout, { ...ocr, zoom: { QKCNBNLD9: ["reference QKCNBNLD9", "QKCNBNLD9"] } }).status, "review");
});
