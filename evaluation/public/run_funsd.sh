#!/usr/bin/env bash
# Real public forms: FUNSD (199 scanned forms, research use; not redistributed here).
# Downloads FUNSD, runs the full guard (every possible model answer) and the leak check on every page.
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
curl -sSL -o "$tmp/funsd.zip" https://guillaumejaume.github.io/FUNSD/dataset.zip
python3 -I - "$tmp" <<'PY'
import glob, json, os, shutil, sys, zipfile
tmp = sys.argv[1]; zipfile.ZipFile(f"{tmp}/funsd.zip").extractall(f"{tmp}/x")
docs = []
for f in sorted(glob.glob(f"{tmp}/x/dataset/*/images/*.png")):
    split = "train" if "training" in f else "test"; name = f"funsd-{split}-{os.path.basename(f)}"
    shutil.copy(f, f"dist/heldout/{name}")
    docs.append(dict(file=name, expected=None, category="no_reference", note=f"FUNSD {split} (public scanned form, no SHA payer reference)"))
json.dump(dict(documents=docs, variants=[]), open("dist/heldout/cases-funsd.json", "w"))
print(len(docs), "pages")
PY
python3 evaluation/heldout/run.py cases-funsd      # every possible model answer, through the guard
python3 evaluation/public/funsd_leak.py            # which OCR values could reach a prompt
