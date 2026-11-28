import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalJson, egressManifest, signReceipt, verifyReceipt } from "./receipts.mjs";

const steps = [
  { step: "clean scan", route: "ON_DEVICE", requestBytes: 884, requestSha256: "b5b6ee4b", identifiersInRequest: 0 },
  { step: "clerk confirmation", by: "person at the keyboard" },
  { step: "conflicting references", route: "IN_CLOUD", requestBytes: 849, requestSha256: "65c774fe", identifiersInRequest: 0 },
  { step: "blocked scan", blocked: "leak gate", requestBytes: 900, requestSha256: "aa11bb22", identifiersInRequest: 1 },
];

test("each model request is labeled by what happened; only cloud requests count as leaving the device", () => {
  const manifest = egressManifest(steps);
  assert.deepEqual(manifest.modelRequests.map(entry => entry.outcome), ["processed on this device", "sent to the cloud", "blocked before sending"]);
  assert.deepEqual(manifest.egress.map(entry => entry.step), ["conflicting references"]);
});

test("canonical JSON is key-order independent", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [2, { y: 1, x: 2 }], c: null } }), canonicalJson({ a: { c: null, d: [2, { x: 2, y: 1 }] }, b: 1 }));
});

test("a signed receipt verifies, and any edit to a step, the manifest or the signature fails", async () => {
  const clean = steps.slice(0, 3);
  const signed = await signReceipt({ kind: "claimguard-proof-run", steps: clean, ...egressManifest(clean) });
  assert.equal(signed.egress.length, 1);
  assert.ok((await verifyReceipt(signed)).ok);
  // A request relabeled as processed on this device when its route says cloud fails verification.
  const relabeled = structuredClone(signed);
  relabeled.modelRequests[1].outcome = "processed on this device";
  assert.equal((await verifyReceipt(relabeled)).ok, false);
  const tampered = structuredClone(signed);
  tampered.steps[0].identifiersInRequest = 1;
  const result = await verifyReceipt(tampered);
  assert.equal(result.ok, false);
  assert.equal(result.checks.find(check => /chain/.test(check.name)).ok, false);
  const manifest = structuredClone(signed);
  manifest.stayedOnDevice.pop();
  assert.equal((await verifyReceipt(manifest)).checks.find(check => /Signature/.test(check.name)).ok, false);
  const leaked = structuredClone(signed);
  leaked.modelRequests[0].identifiers = 2;
  assert.equal((await verifyReceipt(leaked)).ok, false);
  const resigned = { ...signed, signature: signed.signature.replace(/^./, c => (c === "A" ? "B" : "A")) };
  assert.equal((await verifyReceipt(resigned)).ok, false);
});

test("a blocked request may contain identifiers; an unblocked one may not", async () => {
  const signed = await signReceipt({ kind: "claimguard-proof-run", steps, ...egressManifest(steps) });
  assert.ok((await verifyReceipt(signed)).ok);
  const unblocked = structuredClone(steps);
  delete unblocked[3].blocked;
  unblocked[3].route = "IN_CLOUD";
  const bad = await signReceipt({ kind: "claimguard-proof-run", steps: unblocked, ...egressManifest(unblocked) });
  assert.equal((await verifyReceipt(bad)).ok, false);
});
