# Notes for Claude

Internal tool for City Skyline Realty staff (non-developers). The owner vibe-codes with Claude;
explain changes in plain language.

## How it works
- Single page app in `src/app.html`; no framework, no npm. `build.ps1` inlines the three vendor
  libraries into `docs/index.html`, which GitHub Pages serves (branch `main`, folder `/docs`,
  custom domain pdf.cityskyline.nyc via `docs/CNAME`; DNS is a CNAME at IONOS). The owner wants
  only GitHub + IONOS, no other hosting. Always run `build.ps1` and commit `docs/index.html` with
  source changes.
- Privacy is a core promise: tenant documents (SSNs, bank statements) must never leave the browser.
  No analytics, no network calls with file data, no external scripts at runtime. The one exception (Davis, Dec 2026):
  the renewal page sends a SCAN's renewal-form page pictures (RTP-8 front, PREF rider page, DHCR rider value page, max 4)
  to the office reader web app. Never send other pages, never send digital files, never add other calls.
- pdf.js worker is inlined as `<script type="text/plain" id="pdfjs-worker">` and loaded via a Blob URL.
  Vendor files must not contain `</script` (checked when they were added).
- Merging uses pdf-lib. RC4 (V1/V2, R2/R3) edit-restricted PDFs are decrypted in `decryptDoc`;
  anything pdf-lib can't copy falls back to rendering pages as JPEGs via pdf.js.
- Auto-sorting (`classify`, `autoGroup`) is tuned to City Skyline/Docuverus application reports
  ("Last Name X Suffix … First Name Y Middle Name") and NTN Decision Point screening reports
  ("Applicant Information Last, First"). If those layouts change, update the regexes there.
- Images: EXIF orientation is applied, plus a manual `turn`. Pages are US Letter with an 18pt margin.

## RS Renewal Forms (`src/renew.html`)
- Batch (Dec 8 2026): every dropped PDF is its own lease in `LEASES` ({docs, V, SRC, CONF, info}). `use(L)` points the
  working globals (docs, V, SRC, CONF, suggestInfo) at one lease; `leaseState` computes a row without changing the active
  one; `renderList` draws the list and the download button; `openLease` puts a lease in the editor. Download loops over
  ready leases, one packet each. Never merge leases. A lease is ready only with no `compute()` errors, and compute()
  now requires a term (marked, or picked by a person with the term buttons/select).
- The public page is back (Dec 8 2026), linked from the merger as "RS renewal forms". One step: drop the current signed lease
  → `readDoc` reads it (pdf.js field values, or text by position on the blank RTP-8 for older/flattened copies) → `suggest`
  picks values → "Check these lines" (`MAIN_ROWS`; extra form details in `MORE_ROWS` under a <details>) → one PDF from
  `makePacket`: RTP-8, the same RTP-8 again, PREF rider pages (`addPrefPages`, drawn with pdf-lib, only with a pref), DHCR
  rider; forms flattened. Name `{bldg}-{apt} RS Lease Renewal + DHCR[ + PREF] _{year of current lease end}_.pdf` (matches
  the office's 226-1C / 864-1A files). No approve buttons; download is blocked only by `compute()` errors (legal rent or
  lease end blank, term not marked/picked, bad amounts, bad step). Early/late/past service dates are warnings.
- New rents are never typed: only current values are editable, and `compute()` always applies the RGB %.
  Additional deposit = new rent the tenant pays (p1/p2: pref if any, else legal) minus deposit held, min 0, per column
  (coordinator/Davis, Dec 8 2026; HSTPA caps a deposit at one month's rent). Never write 0.00 when the deposit is short;
  blank when the deposit wasn't read. The deposit line is the RTP-8's current deposit only (the old offer's "additional"
  ask is a note).
- The term is only from Part B (or the signed rider's dates). The `YYYY-MM-DD` in a file name is shown as a hint, not used.
- Scan reader: `READER_URL` (from `apps-script/reader-url.txt` via build.ps1) is a Google Apps Script web app
  (`apps-script/RenewalReader.gs`, project "Renewal reader (pdf site)", davis@cityskyline.nyc, Execute as me, Anyone).
  It holds the xAI key in Script Properties (XAI_API_KEY) — NEVER put a key in this repo or page. Fixed prompt, grok-4.7,
  /v1/responses, store false, reasoning effort low (same readings, ~20 s instead of 60-120 s), 100 calls/day (GET on the
  URL returns today's count). The page aborts after `READER_LIMIT` (110 s) and shows seconds while waiting; a "reads today"
  error sets `AI.full` so the rest of a batch isn't sent. Pictures are grayscale, longest side 1400 px, JPEG 0.75. `askReader` counts calls in
  `window.__renew.AI.calls`; a digital file must leave it at 0. `fromReader` keeps a model dollar only if it is in that
  page's own OCR words (any confidence) and the RTP-8 sums agree. If the reader fails, the page's own OCR reading is used.
  After editing the .gs, paste it into the project and Deploy > Manage deployments > edit > New version (same URL).
- One PDF is the whole current lease. `readPdf` walks the pages (up to 40 text pages, 20 picture pages, stops once all
  three forms are found). A form starts on its title: `OFFER TO TENANT` (RTP-8 front), `PREFERENTIAL RENT RIDER`, or `RA-LR1`
  (DHCR rider, runs to the end). Other pages continue the form before them: the RTP-8 back mentions the lease rider and
  preferential rent but is still the RTP-8. Two RTP-8 copies: the one with more amounts wins, fields never mixed.
  airSlate packets (612x1008, real text, no fields) are read by position on the blank form (slop 3, then 12).
  airSlate keeps each filled value after the form's own text, so page text is rebuilt in reading order by position
  (`textLines` / `orderedText`) before the PREF regexes run. Its check marks are drawn shapes: `readRtp8` renders the
  RTP-8 front and reads each box by ink. Its DHCR rider is the older RA-LR1 (1/24) revision (names and dates on rider
  page 3, both end dates on an unsigned offer); `riderLabels` reads it next to the page's own labels, then falls back to
  the June 2026 blank's positions. Tested on real packets (Dec 2026), not only fakes.
  Unsigned offers don't mark Part B: with no term, an amount both columns agree on is used, and the lease end waits for
  the term to be picked (a `YYYY-MM-DD` in the file name equal to one term's end is only shown as a hint). Form titles are matched in capitals
  only (a Blumberg lease lists "Preferential Rent Rider" in mixed case). `parsePref` also reads the one-term PREF rider
  wording used with vacancy leases.
- Scans: pages with no text are OCR'd in the page with tesseract.js (`vendor/ocr/`, inlined by `build.ps1`, never loaded from
  the internet; one worker per visit; `window.__renew.OCR.starts` counts boots). Rotation is picked on the first picture page.
  Words are lined up with the blank form by anchor words (`lineUp`), then go through `rtp8Get` / `parseRider` at slop 12;
  check boxes are read by ink. Money from a scan must be confidence 70+ and have cents, or it stays blank. Handwriting often
  stays blank on purpose; don't loosen that. This own reading is the fallback; the office reader (above) is tried first.
- RGB orders are the `RGB` table in the page; add the new order each June and rebuild (check it against the
  RGB's Apartment Orders chart). Split orders get a 6th entry `[lease term, starts after N months, %]`
  (#52, #53, #55); the step is applied to the first-step rent. The "Second step" row under More details fills the step
  from the order and lets it be added or changed by hand (with a warning when it differs from the order).
- The RTP-8 has no boxes for a step, so its boxes show first-step amounts and `addStepPage` appends an addendum
  page. Its "N-year lease, months a-b (...): legal rent $x; preferential rent $y" lines, the PREF rider's
  "$a (first year) and $b (second year, from date)" wording, and "a / b" in a rent box are read back next term
  (the later amount is the current rent). Keep those formats in sync with `parseRtp8` / `parsePref`.
- Fills DHCR RTP-8 (06/26) and RA-LR1 (06/26) with pdf-lib by field name (`rtp8Values`, `riderValues`);
  then flattens them for the one-PDF packet. Checkbox meanings: Check Box13 = Column C rate unknown, Check Box14 = Column F
  different rent, Check Box1/2 = item 5 agreement Yes/No, Check Box4/3 = item 10 sprinkler does/does not.
  Part B and signature dates are left blank. A new DHCR revision means re-checking these names.
- Money is integer cents and rates are parts per 100,000 so rounding is exact (half-up to the cent).
  Pref = current pref × (1 + RGB %), capped at the new legal rent (HSTPA).
- Service date defaults to today. Before today, more than 150 days before the lease ends, or late: warnings only.
- PREF rider: the packet draws it with `addPrefPages` using the wording of `vendor/forms/pref-rider-template.docx`
  (keep them in sync; `parsePref` must read the drawn text back). `prefDocx` (Word version) is kept but not used.
- No tenant data is built into the page and nothing is saved (no localStorage). Test with synthetic
  forms made from `FORMS` via `window.__renew.fillPdf`. Real packets may be dropped in Orca's browser for testing
  (`orca upload`), never committed. `window.__renew.makePacket()` builds the packet in the page for checks.

## Testing
- Browser file:// access may be blocked in the preview pane; serve the folder over localhost
  (e.g. a small PowerShell HttpListener) and drive `window.__merger` (addFiles, build, state, goPages)
  from the console. Use synthetic test PDFs made with pdf-lib, not real tenant documents.
- Keep text lines in synthetic PDFs short; text running off the page isn't extracted.
