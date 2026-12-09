# Tenant PDF Merger

Combines tenant application documents (ID photos, City Skyline application reports, NTN screening
reports, bank statements) into one PDF, grouped by tenant and in a standard order.

- Live site: https://pdf.cityskyline.nyc (once hosting is set up)
- The merger runs entirely in the browser. Documents are never uploaded anywhere. (The renewal page sends only a
  scan's form page pictures to the office reader; see below.)
- The built page is a single self-contained file, so it also works saved locally or emailed.

## Using it

1. Drop the files in. It groups them by tenant and orders each tenant:
   ID photo → application report → screening report → bank statement → pay stub → other.
2. Assign each ID photo to a tenant. Drag the ⋮⋮ handles to move files or whole tenants.
3. Click **Preview pages** to see every page in final order; drag, rotate or remove pages.
4. Name the file and click **Download PDF**.

## RS Renewal Forms (renew.html)

Live at https://pdf.cityskyline.nyc/renew.html (linked from the merger page as "RS renewal forms").
It reads a current signed lease and downloads ONE next-term renewal packet.

1. Drop the current signed lease (one PDF per lease). A signed 2-page RTP-8 scan is enough; a full airSlate packet works
   too. Drop many at once for a batch: each PDF stays its own lease in the **Leases** list (apartment, tenant, rents,
   deposit, term, both new rents, and what is missing). **Check / fix** opens that lease's lines below the list; a change
   there only changes that lease.
2. The page reads the tenant, apartment, street, owner, lease start and end, the term the tenant signed (1 or 2 years),
   legal rent, preferential rent, deposit and sprinkler answer, and works out next term with the RGB table.
3. Glance at the lines under **Check these lines**: tenant, apt, lease end, current legal, current pref, deposit, the RGB
   order and its two percents, both new legal rents, both new prefs, and the additional deposit. Type over a wrong line.
   New rents can't be typed: change the current rent and they are worked out again from the RGB table.
   An unsigned offer doesn't mark the term: the page shows each term's lease end and legal rent from the RTP-8, with a
   button for each. Pick the one the tenant signed, and the lease end and rents fill in. The term is never guessed, and
   a lease with no term picked is not ready.
4. The service date is today; change it if needed. A late or early offer gets a warning but can still be downloaded.
5. Click **Download the packet** (or **Download N ready packets** for a batch): one packet PDF per ready lease. A lease
   with no legal rent, no lease end, or no term is skipped and stays on screen with the reason.

The packet is one PDF, in this order: the filled RTP-8, the same RTP-8 again, the preferential rent rider (only when there
is a preferential rent), and the filled DHCR rider. It is named like the office's files:
`226-1C RS Lease Renewal + DHCR _2026_.pdf`, or `864-1A RS Lease Renewal + DHCR + PREF _2026_.pdf` with a preferential rent
(the year is the year the current lease ends). The forms are flattened, so to change something, fix it on the page and
download again.

**The math.** The new lease starts the day after the current one ends; the RGB order whose dates hold that start is used.
New legal = legal x (1 + RGB %), new preferential = pref x (1 + RGB %) capped at the new legal rent, to the cent (half up).
Additional deposit = the new rent the tenant will pay (the preferential rent if there is one, otherwise the legal rent)
minus the deposit held, or 0 if the deposit already covers it, for each column.

**Scans and the office reader.** A digital file (an airSlate packet) is read entirely in the browser and never sent anywhere.
For a scan (pages with no text), the page first reads it with its built-in OCR, then sends only the pictures of the
form pages (RTP-8 front, and the PREF rider page or DHCR rider value page if the file has them; at most 4) to the office's
reader: a Google Apps Script web app (master copy `apps-script/RenewalReader.gs`, project "Renewal reader (pdf site)" in
davis@cityskyline.nyc's Apps Script) that asks xAI's grok-4.7 (reasoning effort low: about 20 seconds) to read the values.
The page shows the seconds while it waits and stops waiting after 2 minutes, then uses its own reading of the scan. The model does no math. Every dollar it
returns must also appear in this page's own OCR of that page (and the RTP-8's sums must add up), or that line stays blank.
The xAI key is only in that script's Script Properties (copied from the office PC's `XAI_API_KEY` machine variable). It is
NOT in this page, this repo or the sheet. The script only runs its own fixed prompt and stops after 100 reads a day. When it is full, the page stops calling it for
the rest of the batch and marks those scans "the office reader is full for today": type them, or try tomorrow.
Its address is in `apps-script/reader-url.txt`; `build.ps1` puts it in the page.

**Built-in OCR.** A page with no text (a scanned picture) is also read by an OCR engine built into the page. It lines the scan up with the blank DHCR form and reads the boxes. Printed type reads well. Handwriting often
doesn't: any dollar amount that isn't read cleanly (with cents) is left blank to type in, never guessed. A scan that never
shows a form title (for example a 1-page signed lease) is left for typing in. Reading a scan takes about half a minute
(a long scanned lease with the riders at the back can take a few minutes). The 2-page ScanSnap copies in the Leases
folders are usually the signed RTP-8 itself, so they do give the tenant's term and some amounts. Free-market renewal
letters are not rent-stabilized forms; the page says so and doesn't use them.
The engine files are in `vendor/ocr/` and are inlined by `build.ps1`. They must never be loaded from the internet.

The RGB rates are built into the page (`RGB` in `src/renew.html`). Each June, add the new order and
rebuild. Until then, renewals starting after the last order are offered with the "rate unknown" box checked.

**Second-step (split) increases.** Some orders raise the rent in two steps, such as Order #55's 2-year lease:
2.75% for the first year, then 3.2% on top of the first-year rent. Add the step as the last entry of the order's
row, e.g. `[2, 12, '3.2']` (2-year lease, after 12 months, 3.2%). The page fills it in automatically from the order
(under **More details**), and a step can also be added or changed there by hand. When there's a step:
- The RTP-8 boxes show the first-step rents, and a signed addendum page listing both steps follows each RTP-8 copy.
- The PREF rider states both amounts.
- Next term, the page reads the second-step rent back as the current rent.
The blank forms are DHCR's June 2026 versions; when DHCR revises a form, replace the file in
`vendor/forms/` and check the field names still match.

## Project layout

| Path | What it is |
|------|------------|
| `src/app.html` | The app: HTML, CSS and JavaScript. Edit this. |
| `src/renew.html` | RS Renewal Forms page (published as `docs/renew.html`; the renewal reader on the office PC also reads its RGB table). |
| `apps-script/` | The office reader web app's code (`RenewalReader.gs`, no key in it) and its address (`reader-url.txt`). |
| `vendor/forms/` | Blank DHCR RTP-8 and RA-LR1 (base64) and the PREF rider Word template. |
| `vendor/` | pdf-lib 1.17.1 (MIT) and pdf.js 3.11.174 (Apache-2.0), from cdnjs. |
| `vendor/ocr/` | Scan reading for the renewal page: tesseract.js 5.1.1 and tesseract.js-core 5.1.1 (`tesseract-core-simd-lstm.wasm.js` only), Apache-2.0, from npm; English data `eng.traineddata.gz` (4.0.0_best_int, the one tesseract.js 5 uses) from `@tesseract.js-data/eng` 1.0.0, as base64. |
| `build.ps1` | Inlines `vendor/` into `src/app.html` and `src/renew.html` and writes `docs/index.html` and `docs/renew.html`. |
| `docs/` | What GitHub Pages serves. `index.html` is generated, don't edit it by hand. `CNAME` holds the custom domain. |

## Making an update

```powershell
# 1. Edit src/app.html
# 2. Rebuild the deployed page
powershell -ExecutionPolicy Bypass -File build.ps1
# 3. Commit and push; GitHub Pages redeploys automatically in a minute or two
git add -A
git commit -m "Describe the change"
git push
```

## Hosting (GitHub Pages + IONOS DNS)

- GitHub repo → Settings → Pages: Source "Deploy from a branch", branch `main`, folder `/docs`.
  Custom domain `pdf.cityskyline.nyc`, Enforce HTTPS on.
- IONOS DNS for cityskyline.nyc: CNAME record, host `pdf`, points to `davis421.github.io`.
- A `<meta name="robots" content="noindex">` tag keeps the site out of search engines.
