export type TemplateData = Record<string, string>;

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Strips HTML tags for single-line plain-text previews in tables/cards. */
export const stripHtml = (html?: string | null): string => {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
};

/** Turns plain typed paragraphs into <p> HTML blocks; preserves existing HTML if already formatted. */
export const textToHtml = (t: string) => {
  const trimmed = t.trim();
  if (!trimmed) return '';
  if (/^\s*<(p|div|ul|ol|h[1-6]|blockquote)\b/i.test(trimmed)) return trimmed;
  return trimmed
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
    .join('');
};

const LIGHT_PAPER_HEAD_INJECT = `<meta name="color-scheme" content="light only" />
<meta name="darkreader-lock" />
<style id="hzsitd-light-paper">
  :root, html { color-scheme: light only !important; background-color: #e5e7eb !important; color: #111111 !important; filter: none !important; mix-blend-mode: normal !important; }
  body { color-scheme: light only !important; background-color: #e5e7eb !important; color: #111111 !important; filter: none !important; mix-blend-mode: normal !important; }
  .page, .letter, .sheet, .document, main { background-color: #ffffff !important; color: #111111 !important; filter: none !important; mix-blend-mode: normal !important; }
  .hzsitd-letterhead { text-align: center; border-bottom: 2px solid #065f46; padding-bottom: 10px; margin-bottom: 16px; }
  .hzsitd-letterhead-am { font-size: 13pt; font-weight: 700; color: #064e3b; line-height: 1.4; }
  .hzsitd-letterhead-en { font-size: 9.5pt; font-weight: 600; color: #374151; letter-spacing: 0.02em; margin-top: 2px; }
  .hzsitd-letterhead-dir { font-size: 9.5pt; font-weight: 600; color: #047857; margin-top: 4px; }
</style>`;

function buildLetterheadHtml(owningDirectoryName?: string): string {
  const dir = (owningDirectoryName ?? '').trim();
  const dirHtml = dir
    ? `<div class="hzsitd-letterhead-dir">${escapeHtml(dir)}</div>`
    : '';
  return `<div class="hzsitd-letterhead"><div class="hzsitd-letterhead-am">በማዕከላዊ ኢትዮጵያ ክልል መንግስት • የሀዲያ ዞን ሳይንስና ኢንፎርሜሽን ቴክኖሎጂ መምሪያ</div><div class="hzsitd-letterhead-en">Central Ethiopia Regional State • Hadiya Zone Science &amp; Information Technology Department</div>${dirHtml}</div>`;
}

function injectLetterheadIfMissing(html: string, data: TemplateData): string {
  if (/(hzsitd-letterhead|Hadiya Zone|ሀዲያ ዞን)/i.test(html)) {
    return html;
  }
  const letterhead = buildLetterheadHtml(data.owning_directory_name);
  if (/<div\b[^>]*class=(["'])[^"']*\b(page|letter|sheet|document)\b[^"']*\1[^>]*>/i.test(html)) {
    return html.replace(
      /(<div\b[^>]*class=(["'])[^"']*\b(?:page|letter|sheet|document)\b[^"']*\2[^>]*>)/i,
      `$1\n${letterhead}`
    );
  }
  if (/<body\b[^>]*>/i.test(html)) {
    return html.replace(/(<body\b[^>]*>)/i, `$1\n${letterhead}`);
  }
  return `${letterhead}\n${html}`;
}

function ensureLightPaperStyles(html: string): string {
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b([^>]*)>/i, `<head$1>\n${LIGHT_PAPER_HEAD_INJECT}`);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(/<html\b([^>]*)>/i, `<html$1><head>${LIGHT_PAPER_HEAD_INJECT}</head>`);
  }
  return `<!DOCTYPE html><html lang="am"><head><meta charset="utf-8" />${LIGHT_PAPER_HEAD_INJECT}</head><body><div class="page">${html}</div></body></html>`;
}

/**
 * One pass over the HTML template, supporting:
 *   {{name}}             -> escaped string
 *   {{{name}}}           -> raw HTML (used for {{{body}}})
 *   {{#name}}...{{/name}} -> conditional section when non-empty
 */
export function renderTemplate(html: string, data: TemplateData): string {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, '');

  const withBlocks = withoutComments.replace(
    /\{\{#([\w.]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,
    (_match, key: string, inner: string) => ((data[key] ?? '').trim() ? inner : '')
  );

  const merged = withBlocks.replace(
    /\{\{\{\s*([\w.]+)\s*\}\}\}|\{\{\s*([\w.]+)\s*\}\}/g,
    (_match, rawKey: string | undefined, escapedKey: string | undefined) =>
      rawKey !== undefined ? (data[rawKey] ?? '') : escapeHtml(data[escapedKey as string] ?? '')
  );

  const cleaned = merged.replace(/<img\b[^>]*\bsrc=(["'])\1[^>]*>/gi, '');
  const withHeader = injectLetterheadIfMissing(cleaned, data);
  return ensureLightPaperStyles(withHeader);
}

/** Today as YYYY-MM-DD in local time zone. */
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function resolveTemplateUrl(key: string): string {
  if (/^https?:\/\//i.test(key)) return key;
  const apiBase =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    'https://letterportalbackend.onrender.com/api/v1';
  const origin = apiBase.replace(/\/api\/v1\/?$/, '');
  return `${origin}/uploads/${key.replace(/^\/+/, '')}`;
}

/** Plain fallback layout used when no template is selected or the template file fails to download. */
export const DEFAULT_TEMPLATE = `<!DOCTYPE html>
<html lang="am"><head><meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Ethiopic:wght@400;700&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #e5e7eb; font-family: "Nyala", "Noto Sans Ethiopic", Arial, sans-serif; color: #111; font-size: 12pt; line-height: 1.65; }
  .page { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 20mm 22mm; background: #fff; }
  .meta { display: flex; justify-content: space-between; margin-bottom: 8mm; }
  .line { margin: 0 0 2mm; }
  .subject { font-weight: bold; margin: 7mm 0; }
  .subject .value { text-decoration: underline; }
  .body { text-align: justify; margin-bottom: 9mm; }
  .body p { margin: 0 0 4.5mm; }
  .sign-row { display: flex; justify-content: space-between; align-items: flex-end; gap: 10mm; margin-top: 12mm; }
  .sign-left img { max-height: 24mm; max-width: 60mm; display: block; margin-bottom: 2mm; }
  .stamp img { max-height: 40mm; max-width: 52mm; display: block; }
  @media print { body { background: #fff; } .page { margin: 0; } }
</style></head>
<body><div class="page">
  <div class="hzsitd-letterhead">
    <div class="hzsitd-letterhead-am">በማዕከላዊ ኢትዮጵያ ክልል መንግስት • የሀዲያ ዞን ሳይንስና ኢንፎርሜሽን ቴክኖሎጂ መምሪያ</div>
    <div class="hzsitd-letterhead-en">Central Ethiopia Regional State • Hadiya Zone Science &amp; Information Technology Department</div>
    {{#owning_directory_name}}<div class="hzsitd-letterhead-dir">{{owning_directory_name}}</div>{{/owning_directory_name}}
  </div>
  <div class="meta"><div><b>ቁጥር፦</b> {{tracking_number}}</div><div><b>ቀን፦</b> {{letter_date_et}}</div></div>
  <p class="line"><b>ለ፦</b> {{received_by_name}} ({{received_directory_name}})</p>
  {{#address}}<p class="line"><b>አድራሻ፦</b> {{address}}</p>{{/address}}
  <div class="subject">ጉዳዩ፦ <span class="value">{{subject}}</span></div>
  <div class="body">{{{body}}}</div>
  <div class="sign-row">
    <div class="sign-left">
      <img alt="Signature" src="{{signature_image}}" />
      <div><b>{{sender_name}}</b></div>
      <div>{{sender_title}}</div>
    </div>
    <div class="stamp"><img alt="Official stamp" src="{{stamp_image}}" /></div>
  </div>
</div></body></html>`;
