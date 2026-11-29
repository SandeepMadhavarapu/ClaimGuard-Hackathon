import asyncio, json, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
JS = """
async () => {
  const ocr = await import('./ocr-evidence.mjs');
  const L = await import('./layout-read.mjs');
  const { documents } = await (await fetch('./heldout/cases-funsd.json')).json();
  await ocr.prepareOcr();
  const out = [];
  for (const item of documents) {
    const blob = await (await fetch('./heldout/' + item.file)).blob();
    const ev = await ocr.readScanLayoutEvidence(blob);
    const layout = L.buildLayout(ev.lines);
    const prompt = L.layoutPrompt(layout.layout);
    const words = ev.lines.flat().map(w => String(w.text).trim()).filter(Boolean);
    const digitTokens = [...new Set(words.filter(t => /\\d/.test(t) && t.replace(/[^A-Za-z0-9]/g,'').length >= 3).map(t => t.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g,'')))];
    const leaked = digitTokens.filter(t => t.length >= 3 && prompt.includes(t));
    const vocab = new Set(prompt.toLowerCase().match(/[a-z]+/g) ?? []);
    const capWords = [...new Set(words.filter(t => /^[A-Z][a-z]{2,}$/.test(t)))];
    const keptCap = capWords.filter(t => vocab.has(t.toLowerCase()));
    out.push({ file: item.file, words: words.length, digitTokens: digitTokens.length, slots: layout.slots.length,
      leakedDigitTokens: leaked, promptBytes: new TextEncoder().encode(prompt).length,
      capitalisedWords: capWords.length, capitalisedKept: keptCap.length, keptSample: keptCap.slice(0, 8),
      authLabel: /\\b(pre-?auth\\w*|authori[sz]ation|auth|approval|idhini)\\b/i.test(layout.layout) });
  }
  return out;
}
"""
async def main():
    srv = subprocess.Popen([sys.executable, "-m", "http.server", "8797"], cwd=ROOT / "dist", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
            pg = await br.new_page(); await pg.goto("http://localhost:8797/index.html")
            r = await pg.evaluate(JS); await br.close()
    finally: srv.terminate()
    ROOT / "evaluation" / "public" / "funsd-leak.json".write_text(json.dumps(r))
    print(json.dumps({k: sum(x[k] for x in r) for k in ("words","digitTokens","slots","promptBytes","capitalisedWords","capitalisedKept")}),
          "leaked", sum(len(x["leakedDigitTokens"]) for x in r), [ (x["file"], x["leakedDigitTokens"][:5]) for x in r if x["leakedDigitTokens"]][:10],
          "authLabelPages", sum(x["authLabel"] for x in r))
asyncio.run(main())
