import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLayout, glyphLookalikes, resolveLayoutSlot } from "./layout-read.mjs";

// A page with one word drawn as solid ink boxes: widths[i] is the ink width of character i.
function draw(text, widths, { x = 200, y = 40, height = 20, gap = 4 } = {}) {
  const width = 600, pageHeight = 100;
  const gray = new Uint8Array(width * pageHeight).fill(255);
  const symbols = [];
  let left = x;
  for (const [index, char] of [...text].entries()) {
    const ink = widths[index];
    const top = char === "-" ? y + 8 : y, bottom = char === "-" ? y + 11 : y + height;
    for (let row = top; row < bottom; row += 1) for (let col = left; col < left + ink; col += 1) gray[row * width + col] = 0;
    symbols.push({ text: char, bbox: { x0: left - 1, y0: y - 1, x1: left + ink, y1: y + height } });
    left += ink + gap;
  }
  const word = { text, confidence: 96, symbols, bbox: { x0: x, y0: y, x1: left, y1: y + height } };
  return { word, pixels: { width, height: pageHeight, gray } };
}
const widthsFor = (text, special = {}) => [...text].map((char, index) => special[index] ?? (char === "-" ? 6 : /[A-Z]/.test(char) ? 12 : 10));

test("a zero printed as a wide letter O is caught; an ordinary zero is not", () => {
  const text = "PA-286250";
  const plain = draw(text, widthsFor(text));
  assert.deepEqual(glyphLookalikes([plain.word], plain.pixels), []);
  const letterO = draw(text, widthsFor(text, { 8: 14 }));
  assert.deepEqual(glyphLookalikes([letterO.word], letterO.pixels), [{ position: 9, read: "0", looksLike: "O" }]);
});

test("a one printed as a bare capital I is caught; an ordinary one is not", () => {
  const text = "PA-561776";
  const one = draw(text, widthsFor(text, { 5: 7 }));
  assert.deepEqual(glyphLookalikes([one.word], one.pixels), []);
  const capitalI = draw(text, widthsFor(text, { 5: 2 }));
  assert.deepEqual(glyphLookalikes([capitalI.word], capitalI.pixels), [{ position: 6, read: "1", looksLike: "I" }]);
});

test("no symbol boxes, or symbols that do not spell the word, means no judgment", () => {
  const { word, pixels } = draw("PA-286250", widthsFor("PA-286250", { 8: 14 }));
  assert.deepEqual(glyphLookalikes([{ ...word, symbols: undefined }], pixels), []);
  assert.deepEqual(glyphLookalikes([{ ...word, symbols: word.symbols.slice(1) }], pixels), []);
});

test("the guard holds a payer reference with a look-alike glyph and names the character", () => {
  const text = "PA-286250";
  const { word, pixels } = draw(text, widthsFor(text, { 8: 14 }));
  const lines = [[{ text: "Preauthorization", confidence: 95 }, { text: "reference:", confidence: 95 }, word]];
  const layout = buildLayout(lines);
  const slot = layout.slots.find(entry => entry.value === text);
  const held = resolveLayoutSlot(JSON.stringify({ slot: slot.id }), layout, { references: 1, candidate: null, pixels });
  assert.equal(held.status, "lookalike");
  assert.equal(held.candidate, null);
  assert.deepEqual(held.lookalikes, [{ position: 9, read: "0", looksLike: "O" }]);
  const clean = draw(text, widthsFor(text));
  const shown = resolveLayoutSlot(JSON.stringify({ slot: slot.id }), buildLayout([[lines[0][0], lines[0][1], clean.word]]), { references: 1, candidate: null, pixels: clean.pixels });
  assert.equal(shown.status, "review");
  assert.equal(shown.candidate.reference, text);
});
