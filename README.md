[![Constrain the model to document slots · animated illustration](https://raw.githubusercontent.com/SandeepMadhavarapu/SandeepMadhavarapu/main/covers/2.gif)](engineering/decisions/01.md)

[**Engineering challenge**](engineering/decisions/01.md) · [View data](engineering/results.csv) · [Inspect code](https://github.com/SandeepMadhavarapu/ClaimGuard-Hackathon/blob/ea9b55b602db237cd0ffd7cc2965da8d9cdee4d4/evidence-review/firebase-ai.mjs#L101-L124) · [Run checks](engineering/decisions/01.md#reproduce)

[**Live demo**](https://claimguard-hackathon.vercel.app/evaluation.html) · [Inspect architecture](https://sandeepmadhavarapu.github.io/SandeepMadhavarapu/os/#engineer/1) · [Reproduce results](https://sandeepmadhavarapu.github.io/SandeepMadhavarapu/os/#engineer/1/run) · [Try an edge case](https://sandeepmadhavarapu.github.io/SandeepMadhavarapu/os/#play/1)

<details>
<summary>Engineering X-ray · Architecture, trade-offs and tests</summary>

A clerk needs the right reference even when several numbers look alike. I built a review flow that reads locally and validates a proposed slot before showing a value.

**Design decision** — A confident extraction can still point at the wrong number. Masking keeps identifiers local, while the validation step can send an uncertain document back to a reviewer.

**Evidence** — In synthetic set B, Nano gave five wrong answers among 32 readable references. A separate 300-document evaluation recorded 109 correct suggestions out of 170 targets and zero wrong suggestions. Different sets cannot establish an improvement. [Held-out evaluations](evaluation/heldout)

**Try it** — Compare wrong suggestions, correct suggestions and deferrals separately. Check the mandatory holds before interpreting accuracy. [Setup and test commands](ENGINEERING.md#reproduce-a-check) · [Static system diagram](docs/project-banner.svg)

</details>

[Evaluation](https://claimguard-hackathon.vercel.app/evaluation.html) · [Engineering guide](ENGINEERING.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md)

# ClaimGuard Evidence Review

[![Web tests](https://github.com/SandeepMadhavarapu/ClaimGuard-Hackathon/actions/workflows/web-tests.yml/badge.svg)](https://github.com/SandeepMadhavarapu/ClaimGuard-Hackathon/actions/workflows/web-tests.yml) [![iOS build and tests](https://github.com/SandeepMadhavarapu/ClaimGuard-Hackathon/actions/workflows/claimguard-ios.yml/badge.svg)](https://github.com/SandeepMadhavarapu/ClaimGuard-Hackathon/actions/workflows/claimguard-ios.yml)

**Catch a missing preauthorization reference before a hospital claim goes out. Patient documents are read on the device. When the cloud helps, it sees the page's layout with every identifier replaced by a slot, never the values.**

Entry for [#BuildHybridAI 2026](https://firebasehybridaihackathon.devpost.com/). Platforms: **Web (Chrome) with Gemini Nano** and **iOS (iPhone) with Apple Foundation Models**, both through Firebase AI Logic.

**Demo video (2:23):** https://youtu.be/xeK5fRvlBDI · **Live demo:** https://claimguard-hackathon.vercel.app/?judge=1 (desktop Chrome) · **Measured results, including misses:** https://claimguard-hackathon.vercel.app/evaluation.html

**Which on-device model?** ClaimGuard calls Chrome's built-in model through Firebase AI Logic and doesn't hard-code one. On a standard Chrome that is **Gemini Nano**, which is what judges will get; measured on blind set B with `nano_v3_gpu_high_tier_model` (Chrome 158): [20/32 correct, five wrong suggestions and seven missed references](evaluation/heldout/results-B-chrome-nano-f5ebfe8.json). All 18 mandatory-review pages were held. All 50 reads stayed on device. The video and the larger benchmarks ran on **Gemma 4**, Chrome's experimental built-in model (enabled via `chrome://flags`), through the same Firebase AI Logic calls.

## System overview

[Watch the demo ↗](https://youtu.be/xeK5fRvlBDI) · [More projects](https://github.com/SandeepMadhavarapu)

```mermaid
flowchart LR
  A["Local OCR"] --> B["Masked layout"] --> C["Validate or defer"]
```

On 50 held-out test pages, Gemini Nano read 20 of 32 readable references correctly, deferred seven and misread five. It deferred all 18 cases that required review. Similar characters like O and 0 remain a challenge.

## Judge quickstart (90 seconds, any desktop Chrome, no flags)

| Time | Do this | What to look for |
|---|---|---|
| 0–60 s | Open the [live demo](https://claimguard-hackathon.vercel.app/?judge=1) and click **Run the 60-second proof** | One pass through a clean scan and a conflict: the SDK-reported route, the exact request's size and SHA-256 with 0 identifiers, Gemini's pick, the guard's decision, your own confirmation, the claim verdict (Ready, then Hold), and a downloadable receipt. |
| *Or step by step:* | | |
| 0–15 s | Open the [live demo](https://claimguard-hackathon.vercel.app/?judge=1), keep **Specialist referral** selected, click **Read with Gemini · private layout** | The status shows where Firebase AI Logic ran (on-device or cloud) and which slot Gemini picked. The reference is highlighted on the scan. |
| 15–30 s | Open **View the exact private-layout request** | The leak gate line (`0 identifiers in the N-byte model input · SHA-256 … · inference ran on this device`, or the cloud route if Nano isn't ready) and the exact text sent: form words and slots like `[ID-2]`, never the values. |
| 30–45 s | Click **Conflicting references**, then read it the same way | The finding stays open and the claim pre-check says **Hold: conflicting payer references on the scan**. **Next step** shows only an approved action and the app's reason; no generated text is shown on a held claim, so **Suggest next step** is disabled by design. |
| 45–60 s | Go back to **Specialist referral**, read it, tick the box and click **Record reference**. The claim turns **Ready to submit** and **Suggest next step** unlocks; pick Kiswahili and click it | Generated guidance only appears for a ready claim. Kiswahili runs in the cloud by design (Chrome's built-in model can't write it); English is on-device first. |
| 60–90 s | Open **Benchmark** and click **Run held-out set B** (or open [measured results](https://claimguard-hackathon.vercel.app/evaluation.html)) | 50 documents never seen during development: readable versus held, and anything wrongly offered as ready, with the stage where each miss happened. |

---

## The problem

Kenya’s [Social Health Insurance Regulations](https://www.refworld.org/sites/default/files/2026-09/kenya_the_social_health_insurance_regulations.pdf) describe preauthorization for specified specialized services. ClaimGuard tests one practical billing scenario: a clerk needs to locate the payer’s reference in a supporting scan. A hospital tracking ID, a referral number, or an O read as a 0 can look plausible in that field.

The supporting documents are scanned referral letters and cover sheets that contain patient information. Uploading them to a general-purpose cloud chatbot is not an option.

## What ClaimGuard does

1. **Read on-device.** Gemini Nano reads the scan in Chrome through Firebase AI Logic (`ONLY_ON_DEVICE`). It returns the labeled reference and an exact quote, or it abstains.
2. **Private layout read (hybrid, works in any Chrome).** Local OCR reads the page on the device. Before any model sees it, every identifier value becomes a slot (`[ID-2]`) and every word outside a fixed public form vocabulary is dropped. Gemini then answers with a slot name or `NONE` through Firebase AI Logic `PREFER_ON_DEVICE`: Gemini Nano when it is ready, the cloud otherwise, with a JSON schema on both routes. The slot is mapped back to the OCR value on the device, and a deterministic label check decides what the clerk sees. **The cloud picks the slot, it never sees the number.** The exact request is viewable in the app.
3. **Cross-check.** Tesseract OCR runs on the same image in a browser worker. If Nano and OCR disagree, the suggestion is withheld and the case goes to manual review. If OCR cannot corroborate a proposal, it is also withheld. When the reads agree, the evidence line is highlighted on the scan.
4. **The clerk confirms.** Nothing is recorded until the clerk compares the value with the original and ticks the confirmation. Payer verification stays pending; ClaimGuard never claims approval.
5. **Explain the rule with hybrid inference.** The policy explanation uses `PREFER_ON_DEVICE`: Nano answers when it is ready, and Firebase AI Logic falls back to the cloud when it isn't. The UI shows which route the SDK actually reported. You can view the exact cloud request, which contains only a fixed, public policy summary.
6. **Suggest the next step with hybrid inference.** After a read, ClaimGuard knows only the outcome type: reference recorded, no payer reference, conflicting references, or needs manual review. It sends just that code and a fixed public demo checklist to Firebase AI Logic (`PREFER_ON_DEVICE` on Web; Apple Foundation Models first, then Gemini, on iOS) and shows the clerk the most important next action. Generated text that adds an identifier, a long number or a link is discarded in favour of the fixed checklist. The exact request is visible in the app, and unknown codes are rejected before any call. No scan, reference, or document text can reach it.
7. **Pre-check the whole claim, on the device.** A synthetic claim is checked against rules published in the Digital Health Agency's [SHA claims submission guide](https://afyalink.dha.go.ke/claim-integration): client registry, facility (FID), practitioner (PUID) and SHA intervention code formats; service dates inside the billable period; a total equal to the sum of item amounts; and a preauthorization reference that matches the one confirmed on the scan and is not another kind of ID. The verdict is **Ready to submit** or **Hold** (a scan with conflicting or missing references holds the claim with that reason), and it exports as a FHIR R4 `OperationOutcome`.
8. **Works offline.** A service worker caches the app, samples and OCR data, so after one visit the Web app reads scans and pre-checks claims in airplane mode. Every export carries the deployed commit (`build.json`). Formats are checked, not looked up, and payer approval still needs verification.

## Why hybrid inference

| Task | Mode | Why |
|---|---|---|
| Read a patient scan (image) | `ONLY_ON_DEVICE` | The image and its text never fall back to the cloud. |
| Read a patient scan (private layout) | `PREFER_ON_DEVICE` | Only form words and slot names are sent, so a cloud fallback can't expose values. Both routes are schema-constrained to `{slot}`. Verified on the live site: 12 cloud requests, 0 containing an identifier value. |
| Judge an unfamiliar label ("Insurer clearance no.") | `PREFER_ON_DEVICE` | Two questions per label, holding only its form words. On the blind set all 662 were answered on the device. |
| Explain the policy rule | `PREFER_ON_DEVICE` (default) | The text is public, so the cloud is a safe fallback. Clerks on machines without Nano still get an answer. |
| Explain the policy rule | `ONLY_IN_CLOUD` (option) | Forces the cloud path for comparison. |
| Suggest the next step | `PREFER_ON_DEVICE` | The input is one of four fixed outcome codes plus a public checklist, so a cloud fallback cannot expose patient data. |
| Next step in Kiswahili | `ONLY_IN_CLOUD` | Kiswahili is not a Gemini Nano output language (Chrome lists de, en, es, fr, ja), so this fixed public request is routed to Gemini in the cloud by design. |

Every result is labeled from `response.inferenceSource` (On-device or Cloud). If the SDK reports a route the call did not allow, the result is rejected. The **Runtime trace** panel logs each action, its route and its latency, without any document text.

Firebase AI Logic is imported and called at runtime in [`evidence-review/firebase-ai.mjs`](evidence-review/firebase-ai.mjs) (`getAI`, `getGenerativeModel`, `InferenceMode`, `generateContent`), with Firebase App Check (reCAPTCHA) initialized before any call.

## Judge walkthrough (about 3 minutes)

### Web (Chrome)

Open the [live demo](https://claimguard-hackathon.vercel.app/?judge=1) in desktop Chrome. Everything except Chrome's on-device model works in any Chrome. For the on-device model, follow the [Firebase Chrome setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) (Chrome 139+, the `prompt-api-for-gemini-nano-multimodal-input` flag, then let the model download).

1. **Specialist referral.** Click **Read with Gemini · private layout** (any Chrome; open **View the exact private-layout request** to see what was sent), **Read with Gemini Nano** (on-device) or **Read with local OCR** (no setup). Nano's answer is shown only when local OCR reads the same reference, with the line highlighted. Tick the confirmation, then click **Record reference**.
2. **Pending referral.** The only ID on the page is a hospital tracking ID. ClaimGuard abstains instead of guessing.
3. **Conflicting references.** Two references are printed, so the finding stays open and the claim pre-check says **Hold: conflicting payer references on the scan**. **Next step** shows the approved action ("Ask the payer which reference applies… Do not choose one yourself.") and the app's own reason for the hold. While a claim is on hold, no model text is shown and **Suggest next step** is disabled: the app decides the action, not the model.
3b. **Guidance on a ready claim.** Record the Specialist referral reference (step 1) so the claim turns **Ready to submit**. Under **Next step**, click **Suggest next step · on-device first**, or pick Kiswahili. Only the outcome code and a public checklist are sent (open **View the exact request**); the status line shows whether the on-device model or the cloud answered, and any text that contradicts the approved action is discarded.
4. **Policy and cloud request.** Click **View the exact cloud request**, then **Explain policy · on-device first**.
5. **Claim pre-check.** Record the Specialist referral reference and the synthetic claim turns **Ready to submit**. Click **Load a claim with errors** to see four rule failures, then **Export FHIR OperationOutcome**.
6. **Benchmark 12 labeled scans.** Run Gemini Nano, the local OCR baseline and the private layout read on the same 12 synthetic scans. The report shows Nano alone, the Nano + OCR gate, the route each private-layout read took, the stage where each miss happened (OCR, model or guard), and a guard sweep that tries every slot on every scan. Six scans contain a payer reference and six require abstention, including faint print, low resolution, leading zeros, an O/0 trap, blank fields and conflicting references.

### iOS (iPhone)

The demo video shows the native app on an iPhone 17 in airplane mode: the private layout read on Apple Foundation Models, a withheld conflict with only the approved action shown, and a 50-document held-out run on the device (18/18 must-hold pages held; 5 readable pages shown with a look-alike character, which the clerk checks against the scan). The cloud route was verified online with App Check. A public TestFlight link is not available because this entry has no paid Apple Developer team. To run it yourself, use the build paths in the [iOS section](#ios) below.

All documents in the demo are synthetic. There is no real patient data.

## Run it locally

Requires desktop Chrome with Gemini Nano support. See the [Firebase hybrid web guide](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started).

```sh
git clone https://github.com/SandeepMadhavarapu/ClaimGuard-Hackathon
cd ClaimGuard-Hackathon
python -m http.server 8000 --bind 127.0.0.1 --directory evidence-review
```

Then open http://127.0.0.1:8000/?judge=1. Local OCR, manual entry and the OCR benchmark work immediately.

To enable Gemini Nano and the cloud explanation:

1. Create a Firebase project, register a web app, and enable **Firebase AI Logic** with the Gemini Developer API.
2. Register the app with **App Check** using reCAPTCHA v3.
3. Copy `evidence-review/firebase-config.example.json` to `evidence-review/firebase-config.local.json` and fill in your web config and reCAPTCHA site key. This file is ignored by Git.
4. On localhost, set `"localDebug": true` and register the debug token printed in Chrome's console in the Firebase console.

To deploy (Vercel), set the `CLAIMGUARD_FIREBASE_CONFIG` environment variable to the same JSON with a reCAPTCHA Enterprise key registered for your domain. `tools/build-vercel.mjs` writes it into the build.

Full details, the benchmark methodology and the network capture tool are in [`evidence-review/README.md`](evidence-review/README.md).

## Held-out evaluation (50 new documents)

Two held-out sets of 50 distinct synthetic documents each (6 layouts, 5 fonts, familiar and unfamiliar label wordings, O/0 and I/1 look-alikes, conflicts, two-document pages, pending and blank fields), plus 30 degraded variants per set, reported separately. Set A was run against frozen code and exposed a real bug: the OCR label rule offered one of two references when the second used an unfamiliar label. It became the development set. Set B was generated after the fixes, with a new seed and four never-seen label wordings, and scored once.

**Set B, real Gemini on the deployed build (28b575a):** of 32 readable documents, the private layout read extracted **19** correctly and held 8. On 5, all look-alikes, OCR misread one character on the correctly labeled line. Of 18 documents that must be held, it held **18** and wrongly offered **0**; on 5 conflict pages Gemini picked a slot and the guard held them anyway. All 50 real requests (40.7 KB) were captured, and none contained a digit outside a slot name. p50 705 ms. **Same 50 documents in Chrome, fully on-device, on two built-in models (Chrome 158.0.8127.89, Windows laptop, build f5ebfe8).** Gemini Nano (`nano_v3_gpu_high_tier_model` 2025.8.8.1141, GPU): **20/32** extracted (the best of any route), 7 held, 5 wrong characters, **18/18 held, 0 wrongly offered**, all 50 reads `ON_DEVICE`, p50 780 ms. Gemma 4, Chrome's experimental built-in model (`gemma4_gpu_high_tier_model` 2026.11.3.1140, GPU, via `chrome://flags/#gemma4-for-built-in-ai`; [screenshot](evaluation/heldout/chrome/on-device-internals-models.png)): 11/32 extracted, 17 held, 4 wrong characters, **18/18 held, 0 wrongly offered**, all 50 `ON_DEVICE`, p50 2.8 s. Gemma 4 lost 10 readable documents at the model stage by answering with something other than a slot. **After constraining the answer to the layout's slot names or NONE (6e86516), Gemma 4 on set B: 20/32 extracted (from 11), 7 held, 5 wrong characters, 0 lost at the model, 18/18 held, 0 wrongly offered** (a regression re-run on the set that motivated the change; blind set C is reported below). **Same 50 documents on iPhone 17:** on-device in airplane mode 15/32 extracted, 14 held, 3 wrong characters; cloud 18/32, 8 held, 6 wrong characters. **18/18 held and 0 wrongly offered on every route and model** (Chrome Nano 3 and Gemma 4 on-device, Chrome cloud, iPhone cloud, iPhone on-device), with 0 identifiers in any request. **Blind set C (seed 20261130, four more never-seen label wordings), generated after adding the slot enum and scored once on Gemma 4 on-device (87e28b7):** 20/32 extracted (up from 11/32 on set B), 6 held, 6 wrong characters (all O/0 or I/1 look-alikes), and **17 of 18 must-hold pages held, 1 wrongly offered**. The miss, c21, printed "Original preauthorization: DEMO-PA-" with "459714" wrapped onto the next line, so OCR saw only the amended reference and no conflict. The fix joins identifiers wrapped across lines and holds any page where a payer label is followed by an unreadable fragment; after it, the worst-case sweep holds c21 under every possible model answer, and set B shows no regression. Set C is now a development set, like set A. Full tables, method, a filterable replay of all 50 real-model rows, and misses: [evaluation.html](https://claimguard-hackathon.vercel.app/evaluation.html) · code: [`evaluation/heldout`](evaluation/heldout).

**Which on-device model?** Firebase AI Logic reports *where* a request ran (`ON_DEVICE` or `IN_CLOUD`), not which built-in model Chrome used, so the app labels on-device answers "Chrome built-in model". Chrome uses Gemini Nano by default; we also measured Gemma 4 through Chrome's experimental flag. Exact versions, from `chrome://on-device-internals`, are on the [evaluation page](https://claimguard-hackathon.vercel.app/evaluation.html).

## At scale: 600 more scans and 200,000 generated pages

**Set D** (seed 20261201, built after the public-format hardening) is 600 rendered synthetic documents plus 120 blurred, low-resolution and skewed variants, covering public SHA formats (preauth and provider tokens, CR, SHA member, FID, PUID, intervention codes, claim UUIDs), Kenyan national ID, phone and KRA PIN shapes, prompt-injection text, Kiswahili labels, Unicode dashes, references wrapped across lines or printed in pieces, look-alike characters, conflicts and pending fields. Every scan runs through the app's real OCR, layout, leak gate and guard ([`evaluation/heldout/run.py`](evaluation/heldout/run.py); results [`results-D-08839dd.json`](evaluation/heldout/results-D-08839dd.json)):

| Set D, 600 documents | Result |
|---|---|
| Must-hold pages held (label-faithful model) | **250 / 250** |
| Readable references extracted | **275 / 350** (72 held for review; 3 shown with a wrong character, down from 38 before the OCR checks below) |
| Requests that contained an identifier | **0 of 720** |
| Degraded variants: must-hold held | 53 / 54 (the miss: a skewed table where OCR lost one row's label entirely) |

Set D first found **8 must-hold pages wrongly offered**. The causes were real: Tesseract's single-block mode skipped bordered table rows; a label at the end of a line lost its value on the next; a blank payer field followed by a misread "Patient ID" lent its label to a national ID; OCR garbled or truncated a second reference. The fixes: every scan is now read twice (Tesseract modes 4 and 6) and held if the readings disagree; labels carry across a line break and close at a colon; garbled or hyphen-ending values after a payer label hold the page. Sets B and C stayed at 18/18 held and rose to 24/32 and 23/32 extracted. A further rule that would have caught the skewed-table miss was measured and rejected: it held 61 more readable pages.

**Live Gemma 4 on the deployed build (0cd939e, Chrome 158, `gemma4_gpu_high_tier_model` 2026.11.3.1140), every document and variant scored once, all 800 reads `ON_DEVICE`:**

| Live run | Must-hold held | Readable extracted | Held for review | Wrong character | p50 |
|---|---|---|---|---|---|
| Set D, 600 documents | **250 / 250** | 278 / 350 | 36 | 36 | 1.55 s |
| Set D, 120 degraded variants | 53 / 54 | 22 / 66 | 39 | 5 | 1.55 s |
| Set C + 30 variants (development set) | **24 / 24** | 32 / 56 | 13 | 11 | 1.68 s |

The real model matched the replay on the pages that matter. `c21`, the wrapped reference that set C first missed, is now held: Gemma 4 picked a slot and the guard held the page as a conflict. `d354-skew`, the skewed table the replay also missed, was **wrongly offered** live too, the one miss in 304 must-hold pages; its clean, blurred and low-resolution copies were held. Reports: [`results-D-chrome-gemma4-0cd939e.json`](evaluation/heldout/results-D-chrome-gemma4-0cd939e.json) (all 720 rows), [`results-C-chrome-gemma4-0cd939e.json`](evaluation/heldout/results-C-chrome-gemma4-0cd939e.json).

**OCR checks for wrong characters (final: 1a8d2cb).** Three checks, each measured on the replay of every set before shipping:
- *Glyph shape*: a letter O is wider than the digits beside it, a capital I is a bare stroke, and a serif I has matching serifs on both sides where a 1 has a flag.
- *Enlarged re-read*: a mixed letter-and-digit code (like 8VDU8KMQZT, where OCR swaps 8/B, 5/S, 4/A) is read again from its own box at 2x and 3x; it is shown only if both reads match it exactly.
- *A payer label printed twice* holds the page, even when OCR read only one of the values.

| Label-faithful replay | Wrong value shown, before → after | Correct references held instead |
|---|---|---|
| Set D, 600 documents | 38 → **3** | 10 |
| Set E, 600 documents | 38 → **3** | 7 |
| Set C, 50 documents | 7 → 1 | 0 |
| Set B, 50 documents | 6 → 0 | 0 |

The 6 left in D and E are a letter O printed in a font where it is drawn exactly like a zero (and one serif I): no reader, human or OCR, can tell them apart from the pixels. Real SHA references in these formats are all digits, so the digit reading is the right one there.

**Glyph-shape check for O/0 and I/1 (6e5d093).** OCR reads a printed letter O as zero and a capital I as one, with about 98% confidence, so neither a second OCR pass nor a zoomed re-read catches it. The printed shapes still differ: a letter O is 1.2-1.5x as wide as the digits beside it (a real 0 at most 1.14x), and a capital I is a bare stroke under 0.15 of the character height wide (a real 1 at least 0.33). The guard now measures the ink of every 0 and 1 in the payer value on the device and holds the page, naming the character ("character 9 reads as 0 but is shaped like the letter O"). The limits were set on set D, then checked on sets it was not tuned on, including a new blind set E (seed 20261202, same generator, 600 documents + 120 variants):

| Label-faithful model, 0cd939e → 6e5d093 | Extracted | Wrong value shown | Must-hold held |
|---|---|---|---|
| Set D (limits set here), 600 documents | 285 → **285** | 38 → **7** | 250 / 250 |
| **Blind set E**, 600 documents | 285 → **283** | 38 → **8** | 250 / 250 |
| Blind set E, 120 degraded copies | 36 → 33 | 4 → 2 | **54 / 54** |
| Set B, 32 readable | 24 → **24** | 6 → **0** | 18 / 18 |
| Set C, 32 readable | 23 → **23** | 7 → **2** | 18 / 18 |

On blind set E it removed 30 of 38 wrong values and held 2 correct ones. What it still misses: some look-alikes in serif and monospace fonts, and letter/digit swaps in random tokens (8/B, 5/S, 4/A), which the clerk sees with the existing look-alike warning. Live Gemma 4 on the deployed 6e5d093 build, set D with variants, 720 reads all `ON_DEVICE`, p50 1.42 s:

| Live Gemma 4, 0cd939e → 6e5d093 | Extracted | Wrong value shown | Must-hold held |
|---|---|---|---|
| Set D, 600 documents | 278 → 277 | **36 → 7** | 250 / 250 |
| Set D, 120 degraded copies | 22 → 20 | 5 → 2 | 53 / 54 (`d354-skew`, unchanged) |

The check held 33 look-alikes live. Report: [`results-D-chrome-gemma4-6e5d093.json`](evaluation/heldout/results-D-chrome-gemma4-6e5d093.json). Reports: `evaluation/heldout/results-{B,C,D,E}-6e5d093.json`. The iPhone app reads with Apple Vision and does not have this check yet.

**Fuzzer:** [`fuzz.mjs`](evidence-review/fuzz.mjs) generates pages from the same categories with random order, wraps, dashes, casing, injections and distractors, and resolves every possible model answer for each. 200,000 pages: **0 wrong values shown, 0 identifiers in a prompt, 66,604 / 66,604 readable references readable**. It found two bugs on the way (codes printed in pieces with letter-only or vocabulary-word pieces), both fixed; 5,000 pages run in the test suite.

**Signed receipts:** the proof run and the run log now download as signed receipts: a SHA-256 hash chain over every step, an Ed25519 signature from a non-extractable key that stays in the browser, and a record of every model request labeled by what happened (processed on this device, sent to the cloud, or blocked before sending), with its size, SHA-256 and identifier count, plus what stayed on the device. [`verify.html`](https://claimguard-hackathon.vercel.app/verify.html) checks a receipt in the browser; change one character and it fails. Findings also export as CSV.

## What the model adds, and where it doesn't

We measured this directly, the way a judge would ask it: what does ClaimGuard get with no model at all?

**On forms with a known payer label, the model adds nothing, by design.** The guard only accepts a pick that sits next to a known payer label (preauthorization, authorization, approval, PA, idhini), so a rule that takes that value scores the same as the model. On set D's 600 documents:

| Set D, 350 readable / 250 must-hold | Correct | Wrong value shown | Must-hold wrongly offered |
|---|---|---|---|
| OCR rule alone (no model, no layout) | 40 | 5 | 2 |
| Label rule + guard (no model) | 285 | 7 | 0 |
| Live Gemma 4 + guard (6e5d093) | 277 | 7 (the same 7) | 0 |

**The model's job is the forms the label rule can't read.** Real forms also say "Insurer clearance no.", "Letter of undertaking", "Payment guarantee no." or "Nambari ya kibali", and they carry look-alikes: "Consent form no.", "Confirmation SMS code", "Prescription endorsement code". On those pages the label rule finds nothing, and a rule that takes any value whose label has an approval word offers the look-alikes. Only reading what a label means separates them.

So for a page with no known payer label, ClaimGuard asks the model about each unfamiliar label on its own, with two questions: *what is that number?* and *who issued it?* Each question holds only the label's form words, never an identifier, and passes the same leak gate. A value is shown only if exactly one label gets A from both questions, and the clerk sees which label the model read. A label with a word the vocabulary dropped, or one saying original/revised, is never judged this way; the page is held.

Three new sets test this. F was used to build the design. G was blind for its first run, and two guard fixes and the second question came from that run. H was generated after the final design was committed and run once.

| Unfamiliar labels | Correct (of readable) | Must-hold wrongly offered |
|---|---|---|
| F · label rule, no model | 26 / 170 | 0 / 130 |
| F · approval-word rule, no model | 88 / 170 | **71 / 130** |
| F · Gemma 4 picks the slot (first design) | 126 / 170 | 39 / 130 |
| F · Gemma 4 + one label question | 111 / 170 | 2 / 130 |
| F · cloud model picks the slot | 136 / 170 | 2 / 130 |
| G · Gemma 4 + one label question, **blind first run** | 117 / 206 | 9 / 154 |
| G · after the two fixes (not blind) | 119 / 206 | 10 / 154, every one "prescription endorsement code" |
| **H · Gemma 4 + two label questions, blind, run once** | **129 / 170** | **2 / 130** |
| H · same run, 60 degraded copies | 5 / 30 | 0 / 30 |
| H · label rule, no model | 26 / 170 | 0 / 130 |
| H · approval-word rule, no model | 90 / 170 | **60 / 130** |
| H · a perfect model, same guard | 156 / 170 | 0 / 130 |

On the blind set the model finds 129 references the label rule can't (26), while the best rule a judge might write instead offers 60 of 130 pages that must be held. The model's two misses were both "Order confirmation no.", which it said was the payer's approval on both questions. Asked again later, it said no: the on-device model doesn't answer the same way every time. So each question is now asked twice, with the answer order swapped, and a label counts only if all four answers say payer (asking stops at the first no). Then a new blind set I, run once:

| Blind set I (run once, build 2e8b1f5) | Correct | Wrong value shown | Must-hold wrongly offered |
|---|---|---|---|
| Label rule, no model | 25 / 170 | 0 | 0 / 130 |
| Approval-word rule, no model | 88 / 170 | 0 | **70 / 130** |
| **Gemma 4 + four-answer label check** | **120 / 170** | 5 | **1 / 130** |
| Same run, 60 degraded copies | 21 / 39 | 3 | 0 / 21 |

Every one of those 9 errors was fixed afterwards, so set I is not blind for the fixes: the one wrong offer was a page with two letters both labeled "Payer clearance ref" where OCR read only one value (a payer label printed twice now holds the page), and the 8 wrong values were OCR misreads of mixed letter-and-digit codes (see the OCR checks below). Replaying the same model answers on the final code, all 9 are held. Then set I live again on the final build (55152f6, 360 reads and 838 label questions, all on the device):

| Set I live, final build | Correct | Wrong value shown | Must-hold wrongly offered |
|---|---|---|---|
| **300 documents** | **109 / 170** (label rule: 25) | **0** | **0 / 130** |
| 60 degraded copies | 19 / 39 | 1 (a low-resolution copy) | 0 / 21 |

Report: [`results-I-chrome-gemma4-55152f6.json`](evaluation/heldout/results-I-chrome-gemma4-55152f6.json). The stricter checks cost recall (120 → 109 on the documents): those pages are held for the clerk to type, not shown wrong. Every shown value still waits for the clerk, and on these pages the clerk is told which label the model read. All 662 label questions on set H were answered on the device. Reports: `evaluation/heldout/results-{F,G,H}-*.json`; the no-model rules are in `results-H-c3792a4.json`.

**On-device vs cloud.** The same layout prompt was sent to the cloud only (`?route=cloud`). It is safe to send because it holds no identifier values. On set B the two routes gave identical results: 41 / 56 correct, 1 wrong, 24 / 24 held, on-device at 1.5 s per read ([device](evaluation/heldout/results-B-chrome-gemma4-c3792a4.json), [cloud](evaluation/heldout/results-B-cloud-be3f3bd.json)). On unfamiliar labels the cloud model picks far better than the on-device model (set F: 2 vs 39 must-hold wrongly offered, 0.7 s vs 2.4 s); the two-question check brings the device to the same 2 while keeping every request on the laptop. A cloud run of set G stopped at the free tier's daily request limit, so it is not reported.

**Real public forms, not written by us.** [FUNSD](https://guillaumejaume.github.io/FUNSD/) is 199 real scanned business forms. None holds an SHA payer reference, so the right answer is to show nothing. Across all 199, under every possible model answer (1,251 picks tried), nothing was shown. 1,860 different values containing numbers were read by OCR, and none reached a model prompt. 23 of the forms carry an "approved" or "authorization" label. FUNSD's images are not redistributed here; [`evaluation/public/run_funsd.sh`](evaluation/public/run_funsd.sh) downloads them and reruns both checks ([`funsd-leak.json`](evaluation/public/funsd-leak.json), [`results-FUNSD-0490b06.json`](evaluation/heldout/results-FUNSD-0490b06.json)).

The unfamiliar-label path is Web only; the iPhone app holds any page without a known payer label.

## Measured results (Web)

Live site, Nov 27–28, 2026, same 12 synthetic scans (6 with a payer reference, 6 that require abstention):

| Method | Route | Correct outcomes | Notes |
|---|---|---|---|
| Private layout read + guard | **Gemini Nano on-device** (Chrome 158, all 12 `ON_DEVICE`) | **11/12** | p50 740 ms · 0 of 40 possible slot picks would show a wrong value · 5 wrong slot picks blocked |
| Private layout read + guard | **Gemma 4 on-device** (Chrome 158, all 12 `ON_DEVICE`) | 10/12 | p50 2.7 s · 0 of 40 possible slot picks would show a wrong value · image-only Gemma 4: 8/12, with OCR gate 10/12 |
| Private layout read + guard | Cloud (earlier machine without Nano) | 11/12 | p50 669 ms · 0 of 40 possible slot picks would show a wrong value · 12 requests, 0 with an identifier value |
| Gemini Nano (image, JSON schema) alone | On-device | 9/12 earlier · **7/12** on Chrome 158 | p50 1.6 s earlier · 2.2 s on Chrome 158 (first read 27 s while the model loads) |
| Gemini Nano + OCR gate | On-device | 11/12 earlier · **10/12** on Chrome 158 | 3 and 4 wrong proposals blocked |
| Local OCR only | On-device | 11/12 | |

Reading the whole image with Nano varies by machine and model build; the private layout read, where Nano only picks a slot from OCR text, held at 11/12 on-device and in the cloud. That is why it is the default read. The one miss on every Web route is the deliberate O-versus-0 scan: OCR reads the zero as a letter O, and ClaimGuard withholds rather than shows it.

## Tests

```sh
node --experimental-vm-modules --test "evidence-review/*.test.mjs" "tools/*.test.mjs"
```

104 Web tests (plus 23 iOS tests) cover the unfamiliar-label check (two identifier-free questions, dropped-word and original/revised holds), the glyph-shape look-alike check, evidence parsing and abstention, the private layout redaction (including a randomized check that no identifier value or out-of-vocabulary word can reach a prompt), the benchmark scorer, scan tools, the privacy meter, and inference routing against a simulated Firebase SDK, plus a stress suite built from public formats in the SHA claims guide (preauth and provider tokens, CR, SHA, FID, PUID and intervention codes, claim UUIDs), Kenyan ID, phone and KRA PIN shapes, prompt injection, Kiswahili labels, OCR splits, line wraps and Unicode dashes: under every possible model answer, no wrong value is shown and no identifier reaches a prompt. The routing tests check that private canaries only reach on-device calls and that only the public prompt reaches cloud or hybrid calls.

## Built with

Firebase AI Logic (Gemini Nano in Chrome, Apple Foundation Models on iPhone, Gemini in the cloud) · Firebase App Check · Tesseract.js · plain JavaScript modules · Vercel · SwiftUI, VisionKit and Vision on iOS

## License

[Apache License 2.0](LICENSE). Third-party components and their licenses are listed in [NOTICE](NOTICE).

## iOS

The native iPhone app is in [ios/ClaimGuard](ios/ClaimGuard). It uses VisionKit capture, on-device Vision OCR, and a Firebase AI Logic session that runs only on Apple Foundation Models for extraction. The OCR text never falls back to the cloud. The public policy explanation and the next-step guidance use a separate hybrid session (Apple Foundation Models first, then Gemini in the cloud) protected by App Check. Their only inputs are fixed public prompts. The private layout read is also on iOS (Apple Foundation Models first, Gemini fallback, slots only), along with the SHA claim pre-check and Kiswahili next steps. The guard is the same as on Web, plus one iOS rule: the model's reference must match exactly one labeled payer line in the OCR text it read.

**Measured on an iPhone 17 (iOS 26.6.1) in airplane mode, Nov 27, 2026, on the same 12 synthetic scans:**

| Method | Correct outcomes | False suggestions | Wrong model proposals blocked | Median time |
|---|---|---|---|---|
| Apple Intelligence + guard | 11/12 (5 extractions, 6 abstentions) | 0 | 5 | 1.2 s |
| Vision OCR only | 11/12 | 0 | n/a | 0.14 s |

The one miss for both methods is the deliberate O-versus-0 case. Offline, the policy explanation answered on-device. Online, the cloud route was verified by Firebase App Check.

### Install on an iPhone

- **With a Mac:** follow the [iOS setup and device checklist](ios/ClaimGuard/README.md) (Xcode, Firebase registration, signing).
- **Without a Mac:** the GitHub Actions workflow `iOS build and tests` builds an unsigned debug `.ipa` on a macOS runner when a `GOOGLE_SERVICE_INFO_PLIST` repository secret is set. Download the `ClaimGuard-debug-ipa` artifact and sign and install it with your own Apple ID using a sideloading tool such as Sideloadly. The debug build shows a **Copy App Check debug token** button. Register that token in Firebase App Check before testing the cloud route.

Requirements: an Apple Intelligence-capable iPhone on iOS 26 with Apple Intelligence turned on. The unsigned IPA and per-install Firebase Debug enrollment are a developer reproduction path. The repository does not currently publish a general iOS judge install link.

**How to evaluate the iPhone app without installing it:** the demo video shows it running on an iPhone 17 (including airplane mode), [`evaluation/heldout/iphone/`](evaluation/heldout/iphone/) has the on-device and cloud held-out screenshots, and every iOS change runs the simulator test suite and a device build on GitHub's macOS runners ([iOS build and tests](../../actions/workflows/claimguard-ios.yml)). The iOS logic (layout read, guard, leak gate, claim check, guidance policy) mirrors the Web modules and is tested with the same cases.
