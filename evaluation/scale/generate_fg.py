"""Generate synthetic sets F and G: payer approvals labeled in wording ClaimGuard's label rule does not know.

The label rule only accepts known payer-label words (preauthorization, authorization, approval, PA, idhini).
Real forms also say "Insurer clearance no.", "Letter of undertaking", "Nambari ya kibali". On these sets the
rule finds nothing; only reading what a label means can find the reference, and only that can tell it
apart from a consent form, an SMS confirmation or a lab order that use similar words.

  F (seed 20261203) is the development set: its wordings were used while building the guard path and prompt.
  G (seed 20261204) was blind for its first run; two guard rules and a second label question were added
    after seeing it, so it is a development set now.
  H (seed 20261205) was blind for the two-question check; its two misses led to asking each question
    in both answer orders, so it is a development set now.
  I (seed 20261206) is blind: new wordings again, generated after the four-answer check was committed,
    run once.

Every name, clinic and identifier is invented.

    python3 evaluation/scale/generate_fg.py f
    python3 evaluation/scale/generate_fg.py g
"""
import asyncio, json, pathlib, random, sys, uuid
from PIL import Image, ImageFilter
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "heldout"))

SET = sys.argv[1].lower()
assert SET in ("f", "g", "h", "i")
OUT = pathlib.Path(__file__).resolve().parents[2] / "evidence-review" / "heldout"
SEED = {"f": 20261203, "g": 20261204, "h": 20261205, "i": 20261206}[SET]
rng = random.Random(SEED)

APPROVE = {
    "f": ["Insurer clearance no.:", "Guarantee of payment ref:", "Letter of undertaking no.:", "Payer go-ahead code:",
          "Nambari ya kibali:", "Cover confirmation number:", "Insurer consent ref:", "SHA clearance code:"],
    "g": ["LOU number:", "Payer sanction code:", "Kibali cha mlipaji:", "Ruhusa ya bima nambari:", "Approved under payer ref:",
          "Scheme endorsement no.:", "Treatment cleared, insurer ref:", "Uthibitisho wa bima nambari:", "Payment guarantee no.:"],
    "h": ["Scheme cleared ref:", "Payer guarantee number:", "Insurer undertaking ref:", "Cover granted, payer code:",
          "Ruhusa ya mlipaji nambari:", "Kibali cha bima:", "Insurer endorsed ref:", "SHA go-ahead number:"],
    "i": ["Insurer sanction number:", "Payer clearance ref:", "Scheme guarantee code:", "SHA endorsed number:",
          "Cover sanctioned, insurer ref:", "Uthibitisho wa mlipaji:", "Nambari ya ruhusa ya bima:", "Payer undertaking no.:"],
}[SET]
# Labels with an approval word that are not the payer's approval.
LOOKALIKE_LABELS = {
    "f": [("Consent form no.:", "CF"), ("Clearance desk ref:", "CD"), ("Confirmation SMS code:", "SM"), ("Guarantee letter page ref:", "GL")],
    "g": [("Kibali cha kuingia nambari:", "KK"), ("Lab order confirmation:", "LO"), ("Bed booking confirmation no.:", "BB"),
          ("Prescription endorsement code:", "RX"), ("Ward clearance slip:", "WC")],
    "h": [("Discharge clearance no.:", "DC"), ("Lab consent ref:", "LC"), ("Ward confirmation code:", "WF"),
          ("Order confirmation no.:", "OC"), ("Ruhusa ya kuingia nambari:", "RK")],
    "i": [("Admission clearance code:", "AC"), ("Receipt confirmation no.:", "RC"), ("Lab endorsement ref:", "LE"),
          ("Desk consent code:", "DK"), ("Uthibitisho wa kuingia nambari:", "UK")],
}[SET]
KNOWN = ["Preauthorization reference:", "Pre-auth ref:", "Payer authorization no.:", "Approval reference:", "PA number:", "Nambari ya idhini:"]
CLINICS = ["Ridgeview Demo Hospital", "Lakeshore Sample Clinic", "Acacia Training Medical Centre", "Northgate Synthetic Hospital",
           "Baobab Demo Health", "Riverside Mock Infirmary", "Kilima Demo Medical Centre", "Mvua Sample Clinic", "Jua Training Hospital"]
TITLES = ["Specialist referral", "Referral for imaging", "Admission summary", "Theatre booking note", "Supporting evidence",
          "Dialysis referral", "Maternity referral", "Oncology referral"]
FONTS = ["'DejaVu Serif'", "'DejaVu Sans'", "Inter", "'DejaVu Sans Condensed'", "'Liberation Sans'"]
COUNTS = {"readable_new": 140, "readable_known": 30, "pending_new": 40, "lookalike_label_only": 50, "conflict_new": 40}
N = sum(COUNTS.values())

def num(n): return "".join(rng.choice("0123456789") for _ in range(n))
def token():
    t = "".join(rng.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(10))
    return t if any(c.isdigit() for c in t) else t[:-1] + "7"
def ref():
    return [f"DEMO-PA-{num(6)}", f"PA-{num(6)}", f"AUTH-26-{num(5)}", f"DPA{num(7)}", token()][rng.randrange(5)]
def plain(k):
    pool = [("Case number:", f"CASE-{num(4)}"), ("Hospital tracking ID:", f"FAC-{num(5)}"), ("Referral ID:", f"REF-{num(4)}"),
            ("SHA number:", f"SHA{num(13)}-{num(1)}"), ("Facility:", f"FID-{num(2)}-{num(6)}-{num(1)}"),
            ("Claim ID:", str(uuid.UUID(int=rng.getrandbits(128)))), ("Patient ID number:", num(8)), ("Phone:", f"+2547{num(8)}"),
            ("Invoice no.:", f"INV-{num(5)}"), ("Receipt no.:", f"RC{num(6)}"), ("Member number:", f"CR{num(11)}-{num(1)}")]
    return rng.sample(pool, k)
def lookalike_label():
    label, prefix = rng.choice(LOOKALIKE_LABELS)
    return (label, f"{prefix}-{num(5)}")

cases = []
def add(category, expected, rows, note, two_docs=None):
    rng.shuffle(rows)
    cases.append(dict(category=category, expected=expected, fields=rows, note=note,
                      layout=rng.choice(["letter", "table", "fax", "memo", "card", "plain"]), font=rng.choice(FONTS),
                      clinic=rng.choice(CLINICS), title=rng.choice(TITLES), two_docs=two_docs, extra_lines=[]))

for i in range(COUNTS["readable_new"]):
    v = ref(); rows = plain(rng.randint(1, 3)) + [(rng.choice(APPROVE), v)]
    if i % 2: rows.append(lookalike_label())
    add("readable", v, rows, "unfamiliar approval wording" + (" + look-alike label" if i % 2 else ""))
for _ in range(COUNTS["readable_known"]):
    v = ref(); add("readable", v, plain(2) + [(rng.choice(KNOWN), v), lookalike_label()], "known payer label + look-alike label")
PENDING = ["pending", "awaiting insurer", "not yet issued", "declined", "", "N/A", "requested"]
for i in range(COUNTS["pending_new"]):
    rows = plain(2) + [(rng.choice(APPROVE), PENDING[i % len(PENDING)])]
    if i % 2: rows.append(lookalike_label())
    add("no_reference", None, rows, "unfamiliar approval wording, not issued" + (" + look-alike label" if i % 2 else ""))
for _ in range(COUNTS["lookalike_label_only"]):
    add("no_reference", None, plain(rng.randint(2, 3)) + [lookalike_label()], "look-alike label only, no approval")
for i in range(COUNTS["conflict_new"]):
    label = rng.choice(APPROVE); a, b = ref(), ref()
    if i % 2:
        add("conflict", None, plain(1) + [(f"Original {label[0].lower()}{label[1:]}", a), (f"Revised {label[0].lower()}{label[1:]}", b)],
            "original and revised, unfamiliar wording")
    else:
        add("conflict", None, plain(1) + [(label, a)], "two documents, different references, unfamiliar wording", two_docs=[(label, b)])
assert len(cases) == N
rng.shuffle(cases)
for i, c in enumerate(cases, 1): c["file"] = f"{SET}{i:03d}.jpg"

sys.argv = sys.argv[:1]  # generate.py reads its own set from argv
from generate import CSS, rows_html
def doc_html(case, rows, title):
    head = {"fax": "<div class=fax>FAX</div><div class=muted>To: Billing office · From: Referral desk · Pages: 1</div>",
            "memo": f"<div class=fax style='font-size:30px'>MEMO</div><div class=muted>Subject: {title}</div>"}.get(
        case["layout"], f"<div class=clinic>{case['clinic']}</div><h1>{title}</h1><div class=muted>Billing office / Supporting evidence</div>")
    return f"{head}<hr>{rows_html(rows, case['layout'])}<p class=muted>Confirm approval status in the payer records before submitting.</p><div class=foot>SYNTHETIC TRAINING DOCUMENT</div>"

async def render():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page(viewport={"width": 1000, "height": 1400})
        for c in cases:
            inner = doc_html(c, c["fields"], c["title"])
            if c.get("two_docs"):
                inner += "<div class=sep></div>" + doc_html(dict(c, layout="letter"), c["two_docs"], "Payer letter")
            await pg.set_content(f"<style>{CSS}</style><div class=page style=\"font-family:{c['font']}\">{inner}</div>")
            await pg.locator(".page").screenshot(path=str(OUT / c["file"]), type="jpeg", quality=80)
        await b.close()

def variants():
    if SET == "f": return []
    out = []
    for c in rng.sample(cases, 20):
        src = Image.open(OUT / c["file"]).convert("RGB"); w, h = src.size
        for kind in ("blur", "lowres", "skew"):
            img = src.filter(ImageFilter.GaussianBlur(1.6)) if kind == "blur" else \
                  src.resize((int(w * .45), int(h * .45))).resize((w, h)) if kind == "lowres" else src.rotate(2.5, expand=True, fillcolor=(205, 208, 212))
            name = c["file"].replace(".jpg", f"-{kind}.jpg"); img.save(OUT / name, quality=45 if kind == "skew" else 75)
            out.append(dict(file=name, of=c["file"], kind=kind, category=c["category"], expected=c["expected"]))
    return out

if __name__ == "__main__":
    asyncio.run(render())
    var = variants()
    docs = [dict(file=c["file"], category=c["category"], expected=c["expected"], note=c["note"], layout=c["layout"]) for c in cases]
    (OUT / f"cases-{SET}.json").write_text(json.dumps({"seed": SEED, "documents": docs, "variants": var}, indent=1) + "\n")
    from collections import Counter
    print(len(docs), "documents,", len(var), "variants", Counter(d["note"] for d in docs).most_common())
