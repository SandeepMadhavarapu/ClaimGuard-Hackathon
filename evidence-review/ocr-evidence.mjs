import { labeledReferences } from "./evidence.mjs";
import { buildLayout, joinWrappedIdentifiers, labeledValues } from "./layout-read.mjs";
import { joinOcrWords, wordsOverlappingFindings } from "./vendor/plainsight/ocr-map.mjs";

function labeledLines(lines) {
  const labels = [];
  for (const words of joinWrappedIdentifiers(lines)) {
    const { text, spans } = joinOcrWords(words);
    for (const match of labeledReferences(text)) labels.push({ match, text, spans });
  }
  return labels;
}

// Number of distinct payer references OCR can read on the page: values under the familiar label
// grammar plus any value whose own label (in any wording) says payer authorization.
export function countOcrReferences(lines) {
  return new Set([...labeledLines(lines).map(label => label.match.reference), ...labeledValues(buildLayout(lines))]).size;
}

export function readOcrCandidate(lines) {
  const labels = labeledLines(lines);
  if (labels.length !== 1 || countOcrReferences(lines) > 1) return null;
  const { text, spans, match } = labels[0];
  const start = text.indexOf(match.quote);
  const words = wordsOverlappingFindings(spans, [{ start, end: start + match.quote.length }]);
  if (!words.length || words.some(word => !validBox(word.bbox)
    || !Number.isFinite(word.confidence) || word.confidence < 55)) return null;
  const box = {
    x0: Math.min(...words.map(word => word.bbox.x0)),
    y0: Math.min(...words.map(word => word.bbox.y0)),
    x1: Math.max(...words.map(word => word.bbox.x1)),
    y1: Math.max(...words.map(word => word.bbox.y1)),
  };
  return { reference: match.reference, quote: match.quote, box };
}

export function locateReference(lines, reference) {
  const candidate = readOcrCandidate(lines);
  return candidate && candidate.reference === reference ? candidate.box : null;
}

function validBox(box) {
  return box && [box.x0, box.y0, box.x1, box.y1].every(Number.isFinite)
    && box.x0 >= 0 && box.y0 >= 0 && box.x1 > box.x0 && box.y1 > box.y0;
}

const assets = new URL("./ocr-runtime/", import.meta.url);
let worker;

async function createLocalWorker() {
  const url = name => new URL(name, assets).href;
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url("tesseract.min.js");
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  return globalThis.Tesseract.createWorker("eng", 1, {
    workerPath: url("worker.min.js"),
    corePath: url("core/"),
    langPath: url("lang/"),
    workerBlobURL: false,
  });
}

export function prepareOcr() {
  worker ??= createLocalWorker().catch(error => {
    worker = undefined;
    throw error;
  });
  return worker;
}

// Tesseract page-segmentation modes: 6 reads the page as one block (it can skip bordered table rows);
// 4 reads columns of lines (keeps table rows with their labels). The private layout read uses both.
async function readScanLines(image, mode = "6") {
  const ocrWorker = await prepareOcr();
  await ocrWorker.setParameters({ tessedit_pageseg_mode: mode });
  const { data } = await ocrWorker.recognize(image, {}, { blocks: true });
  return (data.blocks ?? []).flatMap(block =>
    block.paragraphs.flatMap(paragraph => paragraph.lines.map(line => line.words)));
}

export async function readScanReference(image) {
  return readOcrCandidate(await readScanLines(image));
}

export async function readScanEvidence(image) {
  const lines = await readScanLines(image);
  return { candidate: readOcrCandidate(lines), references: countOcrReferences(lines) };
}

export async function locateOnScan(image, reference) {
  return locateReference(await readScanLines(image), reference);
}

// The scan as grayscale pixels, so the guard can measure the shape of a character OCR read.
async function grayPixels(image) {
  try {
    const bitmap = await createImageBitmap(image);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const gray = new Uint8Array(width * height);
    for (let index = 0; index < gray.length; index += 1) {
      gray[index] = (data[index * 4] * 299 + data[index * 4 + 1] * 587 + data[index * 4 + 2] * 114) / 1000;
    }
    return { width, height, gray };
  } catch {
    return null;
  }
}

// A code whose letters and digits are mixed ("8VDU8KMQZT"): OCR swaps 8/B, 5/S and 4/A in these, and a
// second read of the same word, enlarged, often disagrees when it has. (Not a short letter prefix
// plus a number, like DPA1234567, and not hyphenated formats.)
export const MIXED_CODE = value => /^[A-Za-z0-9]{6,16}$/.test(value) && /\d/.test(value) && !/^[A-Za-z]{0,3}\d+$/.test(value);

// Re-read each mixed code on the page from its own box, enlarged 2x and 3x, as a single line.
async function zoomReads(image, lines) {
  const words = lines.flat().filter(word => word?.bbox && MIXED_CODE(String(word.text ?? "").replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ""))).slice(0, 6);
  if (!words.length) return {};
  const reads = {};
  try {
    const bitmap = await createImageBitmap(image);
    const ocrWorker = await prepareOcr();
    await ocrWorker.setParameters({ tessedit_pageseg_mode: "7" });
    for (const word of words) {
      const value = String(word.text).replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
      const { x0, y0, x1, y1 } = word.bbox;
      const pad = Math.round((y1 - y0) * 0.6);
      const left = Math.max(0, x0 - pad), top = Math.max(0, y0 - pad);
      const width = Math.min(bitmap.width, x1 + pad) - left, height = Math.min(bitmap.height, y1 + pad) - top;
      reads[value] = [];
      for (const scale of [2, 3]) {
        const canvas = new OffscreenCanvas(Math.round(width * scale), Math.round(height * scale));
        const context = canvas.getContext("2d");
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.imageSmoothingQuality = "high";
        context.drawImage(bitmap, left, top, width, height, 0, 0, canvas.width, canvas.height);
        const { data } = await ocrWorker.recognize(await canvas.convertToBlob({ type: "image/png" }));
        reads[value].push(String(data.text ?? "").replace(/[^A-Za-z0-9-\s]/g, " ").trim());
      }
    }
  } catch {
    return {};
  }
  return reads;
}

// Lines plus the OCR rule's own reading, for the private layout read.
export async function readScanLayoutEvidence(image) {
  const lines = await readScanLines(image, "4");
  const alternate = await readScanLines(image, "6");
  return { lines, alternate, candidate: readOcrCandidate(lines), pixels: await grayPixels(image),
    zoom: await zoomReads(image, lines),
    references: Math.max(countOcrReferences(lines), countOcrReferences(alternate)) };
}
