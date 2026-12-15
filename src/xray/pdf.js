import { TAGLINE } from '../lib/disclaimer.js';
// One-click PDF of a result: renders the page section to an image and splits it across Letter pages.
export async function savePdf(el, fileName) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  // Things a page break shouldn't cut through: charts, maps, images, figure grids, table rows,
  // list items and lines of text. Measured in the clone, in canvas pixels (scale 2).
  const SCALE = 2;
  let blocks = [];
  const KEEP = '.keep, .locmap, .loc-aerials, .xr-kpis, .loc-group li, [role=row] > *, li, p, h1, h2, h3, svg, img, .xr-checks, .ex-dl > div, .capg-t tr, .loan-hero';
  const canvas = await html2canvas(el, {
    scale: SCALE, backgroundColor: '#FFFFFF', useCORS: true, logging: false, windowWidth: 1000,
    ignoreElements: (n) => n.classList && n.classList.contains('no-print'),
    onclone: (doc) => {
      // The address and tagline go in each page's footer below, so the on-paper end block is left out.
      doc.querySelectorAll('.print-only').forEach((n) => { n.style.setProperty('display', n.classList.contains('print-foot') ? 'none' : 'flex', 'important'); });
      doc.querySelectorAll('.xr-reveal > *, .pop').forEach((n) => { n.style.animation = 'none'; });
      const clone = doc.querySelector('.xr-result');
      if (clone) {
        clone.style.width = '900px'; clone.style.padding = '8px';
        const top = clone.getBoundingClientRect().top;
        blocks = [...clone.querySelectorAll(KEEP)].map((n) => {
          const r = n.getBoundingClientRect();
          // A section heading should stay with what follows it.
          const extra = n.tagName === 'H2' ? 90 : 0;
          return [(r.top - top) * SCALE, (r.bottom - top + extra) * SCALE];
        }).filter(([a, b]) => b > a);
      }
    },
  });
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageW = pdf.internal.pageSize.getWidth(), pageH = pdf.internal.pageSize.getHeight();
  const margin = 36, imgW = pageW - margin * 2, usableH = pageH - margin * 2 - 14;
  const pxPerPt = canvas.width / imgW;
  const sliceH = Math.floor(usableH * pxPerPt);
  // Page breaks: as low as possible on each page, but moved up above anything that would be cut.
  const cuts = [];
  for (let y0 = 0; y0 < canvas.height;) {
    let end = Math.min(y0 + sliceH, canvas.height);
    if (end < canvas.height) {
      for (let pass = 0; pass < 6; pass++) {
        const hit = blocks.filter(([a, b]) => a < end - 1 && b > end + 1 && a > y0 + sliceH * 0.35 && b - a < sliceH * 0.9);
        if (!hit.length) break;
        end = Math.min(...hit.map(([a]) => a)) - 6;
      }
    }
    cuts.push([y0, end]);
    y0 = end;
  }
  const total = cuts.length;
  let page = 0;
  for (const [y, yEnd] of cuts) {
    const h = yEnd - y;
    const part = document.createElement('canvas');
    part.width = canvas.width; part.height = h;
    part.getContext('2d').drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (page) pdf.addPage();
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, h / pxPerPt);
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
  pdf.save(fileName);
}
