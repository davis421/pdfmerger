// Renewal reader (Apps Script web app) for pdf.cityskyline.nyc/renew.html
//
// The renewal page sends the picture of a SCANNED renewal form page here (RTP-8 front, and the PREF rider or DHCR rider
// value page if the scan has them). This script asks xAI's Grok to read the values and sends them back. Nothing is saved.
//
// - The xAI key lives only in this project's Script Properties as XAI_API_KEY (Project Settings > Script Properties).
//   It is never in this file, in git, or in the web page.
// - The prompt and the model are fixed here, so the web app can't be used to ask Grok anything else.
// - At most 4 pictures per call, 2 MB each, and DAILY_CAP calls a day (CALLS_<date> property counts them).
// - Reasoning effort is low: same readings on the 226-1B test (12/08/2026), about 18 s instead of 60-120 s.
// - The model only reads. The page checks every dollar against its own OCR and does the rent math itself.
//
// Deploy: Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone. The page POSTs text/plain JSON.
// Master copy of this file: apps-script/RenewalReader.gs in the pdfmerger repo (no key in it).

var XAI_URL = 'https://api.x.ai/v1/responses';
var XAI_MODEL = 'grok-4.7';
var DAILY_CAP = 100;
var MAX_IMAGES = 4;
var MAX_IMAGE_CHARS = 2800000;   // base64 characters (about 2 MB)

var PROMPT = [
  'You are reading New York rent-stabilized lease renewal forms for a property manager.',
  'The images are pages of ONE tenant\'s current lease forms. Each image is preceded by its page label.',
  'Possible forms: the DHCR Renewal Lease Form RTP-8 (front page has Part A and Part B), a Preferential Rent Rider,',
  'and the DHCR Lease Rider RA-LR1. Read what is printed or written. Do not calculate, infer or correct anything.',
  '',
  'Rules:',
  '- Copy every dollar amount exactly as written, with cents, e.g. "1,182.60". No $ sign.',
  '- If any digit of an amount is hard to read, or the box is empty, use null and put the field name in "unclear"',
  '  (empty boxes do not go in "unclear"). Never guess a digit.',
  '- Dates exactly as written (e.g. "10/1/2024" or "January 26 2026").',
  '- Check boxes: say what is marked. If two boxes are marked, a mark is crossed out, or you cannot tell, use "unclear".',
  '',
  'Return ONLY this JSON (no prose):',
  '{"rtp8": [ {  // one object per RTP-8 FRONT page',
  '   "page": <page label number>,',
  '   "tenants": str|null, "street": str|null, "apt": str|null, "city_state_zip": str|null,',
  '   "owner_lines": [str, ...],',
  '   "dated": str|null, "lease_expires_item1": str|null,',
  '   "colB_legal_rent": str|null,',
  '   "colC_pct_1yr": str|null, "colC_amount_1yr": str|null, "colC_pct_2yr": str|null, "colC_amount_2yr": str|null,',
  '   "colD_1yr": str|null, "colD_2yr": str|null, "colE_1yr": str|null, "colE_2yr": str|null,',
  '   "colF_new_legal_1yr": str|null, "colF_new_legal_2yr": str|null,',
  '   "colC_unknown_box": "checked"|"unchecked"|"unclear", "colF_different_rent_box": "checked"|"unchecked"|"unclear",',
  '   "current_deposit": str|null, "additional_deposit_1yr": str|null, "additional_deposit_2yr": str|null,',
  '   "air_conditioner": str|null, "appliances": str|null, "421a": str|null, "other_desc": str|null, "other_amount": str|null,',
  '   "total_separate_charges": str|null,',
  '   "item5_rent_1yr": str|null, "item5_rent_2yr": str|null, "item5_agreement": "yes"|"no"|"none"|"unclear",',
  '   "item6_rent_1yr": str|null, "item6_rent_2yr": str|null, "item6_total_1yr": str|null, "item6_total_2yr": str|null,',
  '   "commence_date": str|null, "ends_1yr": str|null, "ends_2yr": str|null,',
  '   "scrie_drie_rent": str|null,',
  '   "sprinkler": "does"|"does_not"|"none"|"unclear", "sprinkler_inspected": str|null,',
  '   "part_b_choice": "one_year"|"two_year"|"vacate"|"none"|"unclear",',
  '   "tenant_signed": true|false, "owner_signed": true|false,',
  '   "unclear": [field names]',
  ' } ],',
  ' "pref": null | {"pages": [labels], "tenants": str|null, "apt": str|null, "lease_start": str|null,',
  '   "legal_rent_1yr": str|null, "pref_rent_1yr": str|null, "ends_1yr": str|null,',
  '   "legal_rent_2yr": str|null, "pref_rent_2yr": str|null, "ends_2yr": str|null, "unclear": [field names]},',
  ' "rider": null | {"pages": [labels], "tenants": str|null, "address": str|null, "apt": str|null,',
  '   "lease_start": str|null, "lease_end": str|null, "lease_end_other": str|null, "owner": str|null, "unclear": [field names]}',
  '}'
].join('\n');

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function today_() {
  return Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd');
}

// GET: how many reads were made today (no tenant data, no key). Used to count calls when testing.
function doGet() {
  var p = PropertiesService.getScriptProperties();
  return reply_({ ok: true, date: today_(), calls: Number(p.getProperty('CALLS_' + today_()) || 0), cap: DAILY_CAP });
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var images = req.images || [];
    if (!images.length || images.length > MAX_IMAGES) return reply_({ ok: false, error: 'Send 1 to ' + MAX_IMAGES + ' page pictures.' });
    for (var i = 0; i < images.length; i++) {
      var d = String(images[i].data || '');
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(d) || d.length > MAX_IMAGE_CHARS) return reply_({ ok: false, error: 'Each page must be a JPEG under 2 MB.' });
    }
    var props = PropertiesService.getScriptProperties();
    var key = props.getProperty('XAI_API_KEY');
    if (!key) return reply_({ ok: false, error: 'The reader has no key set up.' });

    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    var name = 'CALLS_' + today_(), n = Number(props.getProperty(name) || 0);
    if (n >= DAILY_CAP) { lock.releaseLock(); return reply_({ ok: false, error: 'The reader has done ' + DAILY_CAP + ' reads today. Try tomorrow or type the values.' }); }
    props.setProperty(name, String(n + 1));
    lock.releaseLock();

    var content = [{ type: 'input_text', text: PROMPT }];
    for (var j = 0; j < images.length; j++) {
      content.push({ type: 'input_text', text: 'Page ' + (Number(images[j].label) || j + 1) + ':' });
      content.push({ type: 'input_image', image_url: images[j].data, detail: 'high' });
    }
    var res = UrlFetchApp.fetch(XAI_URL, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + key },
      payload: JSON.stringify({ model: XAI_MODEL, input: [{ role: 'user', content: content }], store: false, reasoning: { effort: 'low' } })
    });
    if (res.getResponseCode() !== 200) return reply_({ ok: false, error: 'The reader service answered ' + res.getResponseCode() + '.' });
    var out = JSON.parse(res.getContentText()), text = out.output_text || '';
    if (!text) (out.output || []).forEach(function (item) {
      (item.content || []).forEach(function (c) { if (c.type === 'output_text' || c.type === 'text') text += c.text || ''; });
    });
    var m = text.match(/\{[\s\S]*\}/);
    if (!m) return reply_({ ok: false, error: 'The reader did not answer with values.' });
    return reply_({ ok: true, model: out.model || XAI_MODEL, answer: JSON.parse(m[0]) });
  } catch (err) {
    return reply_({ ok: false, error: 'The reader failed: ' + String(err && err.message || err).slice(0, 200) });
  }
}
