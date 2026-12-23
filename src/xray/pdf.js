import { TAGLINE } from '../lib/disclaimer.js';
// One-click PDF of a result: renders the page section to an image and splits it across Letter pages.
const SCALE = 2;
// Things a page break shouldn't cut through: charts, maps, images, figure grids, table rows,
// list items and lines of text. Measured in the clone, in canvas pixels (scale 2).
const KEEP = '.keep, .locmap, figure, .xr-kpis, .loc-group li, [role=row] > *, li, p, h1, h2, h3, svg, img, .xr-checks, .ex-dl > div, .capg-t tr, .loan-hero';
const LETTER = { w: 612, h: 792, margin: 36 };

// Lay the page out the way the PDF sees it (900 px wide) and measure what matters for page breaks.
function measure(doc) {
  doc.querySelectorAll('.print-only').forEach((n) => { n.style.setProperty('display', n.classList.contains('print-foot') ? 'none' : 'flex', 'important'); });
  doc.querySelectorAll('.xr-reveal > *, .pop').forEach((n) => { n.style.animation = 'none'; });
  doc.querySelectorAll('.xr-more-body').forEach((n) => { n.hidden = false; n.style.setProperty('display', 'flex', 'important'); });
  doc.querySelectorAll('.xr-kpi-rest').forEach((n) => { n.style.setProperty('display', 'none', 'important'); });
  doc.querySelectorAll('.xr-more-btn, .xr-kpi-more').forEach((n) => { n.style.setProperty('display', 'none', 'important'); });
  doc.querySelectorAll('.toc-pg').forEach((n) => { n.textContent = ''; });
  const clone = doc.querySelector('.xr-result');
  if (!clone) return null;
  // Inside a property the report's label and name are hidden on screen (the property header shows them); the PDF needs them back.
  clone.querySelectorAll('.xr-card-flow .xr-kind, .xr-card-flow .xr-head h1, .xr-card-flow .xr-name').forEach((n) => { n.style.setProperty('display', n.tagName === 'H1' ? 'block' : 'inline-block', 'important'); });
  const fnEls = [...clone.querySelectorAll('[data-fn]')];
  fnEls.forEach((n) => { n.style.setProperty('display', 'none', 'important'); });
  clone.style.width = '900px'; clone.style.padding = '8px';
  const box = clone.getBoundingClientRect(), top = box.top, left = box.left;
  // A page's height, in the clone's pixels: a whole section kept together only when it is short,
  // so a tall section never pushes most of a page blank (its rows, lines and pictures still don't split).
  const pageH = (LETTER.h - LETTER.margin * 2 - 14) * (box.width / (LETTER.w - LETTER.margin * 2));
  const blocks = [...clone.querySelectorAll(KEEP)].filter((n) => !(n.classList.contains('xr-sec') && n.getBoundingClientRect().height > pageH * 0.4)).map((n) => {
    const r = n.getBoundingClientRect();
    // A section heading stays with the start of what follows it (its first picture or rows, up to a third of a page).
    if (n.tagName === 'H2') {
      // A heading inside a header row (the Closer Look panel's, for one) goes with what follows the row.
      const host = n.parentElement && /(^|\s|-)head(\s|$)/.test(n.parentElement.className) ? n.parentElement : n;
      const nx = host.nextElementSibling;
      const f0 = nx && (nx.querySelector('figure, svg, .locmap, [role=row], li, p, tr, img') || nx);
      const first = f0 && f0.getBoundingClientRect().height < 4 ? nx : f0;
      const fb = first ? Math.min(first.getBoundingClientRect().bottom, r.bottom + pageH * 0.35) : r.bottom + 45;
      // When the heading opens its section, keep from the section's own top edge (its border and padding too).
      const sec = host.parentElement;
      const t0 = sec && sec.firstElementChild === host && sec.classList.contains('xr-sec') ? Math.min(r.top, sec.getBoundingClientRect().top) : r.top;
      return [(t0 - top) * SCALE, (Math.max(fb, r.bottom) - top) * SCALE];
    }
    return [(r.top - top) * SCALE, (r.bottom - top) * SCALE];
  }).filter(([a, b]) => b > a);
  const breaks = [...clone.querySelectorAll('.cmb-part')].map((n) => (n.getBoundingClientRect().top - top) * SCALE);
  const tocs = [...clone.querySelectorAll('.toc-pg[data-for]')].map((n) => {
    const t = doc.getElementById(n.getAttribute('data-for'));
    const r = n.getBoundingClientRect(), row = n.parentElement.getBoundingClientRect();
    return t ? { id: n.getAttribute('data-for'), x: (r.right - left) * SCALE, y0: (row.top - top) * SCALE, y1: (row.bottom - top) * SCALE, rx: (row.left - left) * SCALE, ty: (t.getBoundingClientRect().top - top) * SCALE, sub: !!n.closest('.toc-subs') } : null;
  }).filter(Boolean);
  const notes = fnEls.map((n) => { const c = n.closest('.cmb-part') || clone; const r = c.getBoundingClientRect(); return { a: (r.top - top) * SCALE, b: (r.bottom - top) * SCALE, text: n.getAttribute('data-fn') }; });
  return { blocks, breaks, tocs, notes, w: box.width * SCALE, h: clone.scrollHeight * SCALE };
}

// Page breaks: as low as possible on each page, but moved up above anything that would be cut,
// and a new page for each report in a combined report.
function cutPages(m, canvasW, canvasH) {
  const imgW = LETTER.w - LETTER.margin * 2, usableH = LETTER.h - LETTER.margin * 2 - 14;
  const pxPerPt = canvasW / imgW;
  const sliceH = Math.floor(usableH * pxPerPt);
  const cuts = [];
  for (let y0 = 0; y0 < canvasH;) {
    let end = Math.min(y0 + sliceH, canvasH);
    if (end < canvasH) {
      for (let pass = 0; pass < 6; pass++) {
        const hit = m.blocks.filter(([a, b]) => a < end - 1 && b > end + 1 && a > y0 + sliceH * 0.55 && b - a < sliceH * 0.9);
        if (!hit.length) break;
        end = Math.min(...hit.map(([a]) => a)) - 6;
      }
    }
    const forced = m.breaks.filter((b) => b > y0 + 40 && b < end - 1);
    if (forced.length) end = Math.min(...forced) - 2;
    cuts.push([y0, end]);
    y0 = end;
  }
  return { cuts, pxPerPt };
}
const pageOf = (cuts, y) => { const i = cuts.findIndex(([a, b]) => y >= a && y < b); return (i < 0 ? cuts.length - 1 : i) + 1; };

// The page each contents line points to, as it will be in the PDF: { id: page }.
// Runs html2canvas's layout only (it stops before drawing).
export async function planPages(el) {
  const { default: html2canvas } = await import('html2canvas');
  let m = null;
  await html2canvas(el, {
    scale: SCALE, backgroundColor: '#FFFFFF', useCORS: true, logging: false, windowWidth: 1000,
    ignoreElements: (n) => n.classList && n.classList.contains('no-print'),
    onclone: (doc) => { m = measure(doc); throw new Error('measured'); },
  }).catch(() => {});
  if (!m) return null;
  const { cuts } = cutPages(m, m.w, m.h);
  return Object.fromEntries(m.tocs.map((t) => [t.id, pageOf(cuts, t.ty + 1)]));
}

// One-click PDF of a result: renders the page section to an image and splits it across Letter pages.
// With { open: true } it returns a link to the PDF instead of saving it (for printing).
export async function savePdf(el, fileName, how) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  let m = { blocks: [], breaks: [], tocs: [], notes: [] };
  const canvas = await html2canvas(el, {
    scale: SCALE, backgroundColor: '#FFFFFF', useCORS: true, logging: false, windowWidth: 1000,
    ignoreElements: (n) => n.classList && n.classList.contains('no-print'),
    onclone: (doc) => { m = measure(doc) || m; },
  });
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageW = pdf.internal.pageSize.getWidth(), pageH = pdf.internal.pageSize.getHeight();
  const margin = LETTER.margin, imgW = pageW - margin * 2;
  const { cuts, pxPerPt } = cutPages(m, canvas.width, canvas.height);
  const tocs = m.tocs;
  const total = cuts.length;
  let page = 0;
  for (const [y, yEnd] of cuts) {
    const h = yEnd - y;
    const part = document.createElement('canvas');
    part.width = canvas.width; part.height = h;
    part.getContext('2d').drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (page) pdf.addPage();
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, h / pxPerPt);
    // Contents: the page each section starts on, and a link to it.
    tocs.filter((t) => t.y1 > y && t.y1 <= yEnd).forEach((t) => {
      const to = pageOf(cuts, t.ty + 1);
      pdf.setFontSize(t.sub ? 9 : 10); pdf.setTextColor(t.sub ? 90 : 15, t.sub ? 98 : 23, t.sub ? 115 : 42);
      const rowH = (t.y1 - t.y0) / pxPerPt;
      pdf.text(String(to), margin + t.x / pxPerPt, margin + (t.y1 - y) / pxPerPt - rowH * 0.2, { align: 'right' });
      pdf.link(margin + t.rx / pxPerPt, margin + (t.y0 - y) / pxPerPt, (t.x - t.rx) / pxPerPt, (t.y1 - t.y0) / pxPerPt, { pageNumber: to });
    });
    // The page's footnote (where its figures come from), small, just above the footer line.
    const fn = (m.notes || []).filter((n) => n.a <= y + 2 && n.b > y + 2).pop();
    if (fn && fn.text) { pdf.setFontSize(7); pdf.setTextColor(110); pdf.text(pdf.splitTextToSize(fn.text, imgW)[0], margin, pageH - margin - 4); }
    pdf.setFontSize(8); pdf.setTextColor(120);
    // The web address and email at the foot of every page, both clickable.
    const fy = pageH - margin + 6;
    pdf.setTextColor(30, 58, 138);
    pdf.textWithLink('perdoor.com', margin, fy, { url: 'https://perdoor.com' });
    let fx = margin + pdf.getTextWidth('perdoor.com');
    pdf.setTextColor(120); pdf.text('  ·  ', fx, fy); fx += pdf.getTextWidth('  ·  ');
    pdf.setTextColor(30, 58, 138);
    pdf.textWithLink('hello@perdoor.com', fx, fy, { url: 'mailto:hello@perdoor.com' });
    pdf.setTextColor(120);
    pdf.text('Page ' + (page + 1) + ' of ' + total, pageW - margin, fy, { align: 'right' });
    if (page === total - 1) { pdf.setFontSize(9); pdf.setTextColor(15, 23, 42); pdf.text(TAGLINE, pageW / 2, fy, { align: 'center' }); }
    page += 1;
  }
  if (how && how.open) return pdf.output('bloburl');
  pdf.save(fileName);
  return null;
}

// The pd tile, used on the "Preparing your PDF" screens.
export const PD_TILE = '<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#1E3A8A"/><g fill="none" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"><rect x="21" y="23" width="22" height="22" rx="4"/><path d="M21 34V54"/><path d="M43 12V34"/></g></svg>';

// Fills a just-opened tab with a clean "Preparing your PDF" screen while the PDF is made.
export function pdfWaitPage(w) {
  try {
    w.document.open();
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Preparing your PDF… · perdoor</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>'
      + 'html,body{height:100%;margin:0}body{display:flex;align-items:center;justify-content:center;background:#FFFFFF;color:#0F172A;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}'
      + '.box{display:flex;flex-direction:column;align-items:center;text-align:center;padding:24px}'
      + '.tile{position:relative;width:64px;height:64px;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px rgba(30,58,138,.18)}.tile svg{display:block}'
      + '.scan{position:absolute;top:0;bottom:0;left:-30%;width:26%;background:linear-gradient(90deg,rgba(157,180,255,0),rgba(157,180,255,.45),rgba(157,180,255,0));border-right:2px solid rgba(201,214,255,.95);animation:s 2.2s ease-in-out infinite}'
      + '@keyframes s{0%{left:-30%}55%{left:104%}100%{left:104%}}'
      + 'h1{font-size:20px;font-weight:650;letter-spacing:-.01em;margin:22px 0 6px}p{margin:0;font-size:14px;color:#64748B}'
      + '.bar{width:180px;height:3px;border-radius:3px;background:#E5E7EB;overflow:hidden;margin-top:20px}.bar i{display:block;width:40%;height:100%;background:#1E3A8A;border-radius:3px;animation:b 1.4s ease-in-out infinite}'
      + '@keyframes b{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}'
      + '.foot{position:fixed;bottom:22px;left:0;right:0;text-align:center;font-size:12px;color:#94A3B8;letter-spacing:.02em}'
      + '@media (prefers-reduced-motion:reduce){.scan,.bar i{animation:none}.scan{display:none}}'
      + '</style></head><body><div class="box"><div class="tile">' + PD_TILE + '<span class="scan"></span></div>'
      + '<h1>Preparing your PDF</h1><p>It opens here in a few seconds, ready to print.</p><div class="bar"><i></i></div></div>'
      + '<div class="foot">perdoor.com</div></body></html>');
    w.document.close();
  } catch (e) { /* ignore */ }
}
