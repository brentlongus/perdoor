import { TAGLINE } from '../lib/disclaimer.js';
// One-click PDF of a result: renders the page section to an image and splits it across Letter pages.
const SCALE = 2;
// Things a page break shouldn't cut through: charts, maps, images, figure grids, table rows,
// list items and lines of text. Measured in the clone, in canvas pixels (scale 2).
const KEEP = '.keep, .locmap, .loc-aerials, .xr-kpis, .loc-group li, [role=row] > *, li, p, h1, h2, h3, svg, img, .xr-checks, .ex-dl > div, .capg-t tr, .loan-hero';
const LETTER = { w: 612, h: 792, margin: 36 };

// Lay the page out the way the PDF sees it (900 px wide) and measure what matters for page breaks.
function measure(doc) {
  doc.querySelectorAll('.print-only').forEach((n) => { n.style.setProperty('display', n.classList.contains('print-foot') ? 'none' : 'flex', 'important'); });
  doc.querySelectorAll('.xr-reveal > *, .pop').forEach((n) => { n.style.animation = 'none'; });
  doc.querySelectorAll('.toc-pg').forEach((n) => { n.textContent = ''; });
  const clone = doc.querySelector('.xr-result');
  if (!clone) return null;
  clone.style.width = '900px'; clone.style.padding = '8px';
  const box = clone.getBoundingClientRect(), top = box.top, left = box.left;
  const blocks = [...clone.querySelectorAll(KEEP)].map((n) => {
    const r = n.getBoundingClientRect();
    const extra = n.tagName === 'H2' ? 90 : 0; // a section heading stays with what follows it
    return [(r.top - top) * SCALE, (r.bottom - top + extra) * SCALE];
  }).filter(([a, b]) => b > a);
  const breaks = [...clone.querySelectorAll('.cmb-part')].map((n) => (n.getBoundingClientRect().top - top) * SCALE);
  const tocs = [...clone.querySelectorAll('.toc-pg[data-for]')].map((n) => {
    const t = doc.getElementById(n.getAttribute('data-for'));
    const r = n.getBoundingClientRect(), row = n.parentElement.getBoundingClientRect();
    return t ? { id: n.getAttribute('data-for'), x: (r.right - left) * SCALE, y0: (row.top - top) * SCALE, y1: (row.bottom - top) * SCALE, rx: (row.left - left) * SCALE, ty: (t.getBoundingClientRect().top - top) * SCALE, sub: !!n.closest('.toc-subs') } : null;
  }).filter(Boolean);
  return { blocks, breaks, tocs, w: box.width * SCALE, h: clone.scrollHeight * SCALE };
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
        const hit = m.blocks.filter(([a, b]) => a < end - 1 && b > end + 1 && a > y0 + sliceH * 0.35 && b - a < sliceH * 0.9);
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
  let m = { blocks: [], breaks: [], tocs: [] };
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
