import TILE from './pdf-tile.png?inline';
// One-click PDF of a result: renders the page section to an image and splits it across Letter pages.
export async function savePdf(el, fileName) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const canvas = await html2canvas(el, {
    scale: 2, backgroundColor: '#FFFFFF', useCORS: true, logging: false, windowWidth: 1000,
    ignoreElements: (n) => n.classList && n.classList.contains('no-print'),
    onclone: (doc) => {
      doc.querySelectorAll('.print-only').forEach((n) => { n.style.setProperty('display', 'flex', 'important'); });
      doc.querySelectorAll('.xr-reveal > *, .pop').forEach((n) => { n.style.animation = 'none'; });
      const clone = doc.querySelector('.xr-result');
      if (clone) { clone.style.width = '900px'; clone.style.padding = '8px'; }
    },
  });
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageW = pdf.internal.pageSize.getWidth(), pageH = pdf.internal.pageSize.getHeight();
  const margin = 36, imgW = pageW - margin * 2, usableH = pageH - margin * 2 - 14;
  const pxPerPt = canvas.width / imgW;
  const sliceH = Math.floor(usableH * pxPerPt);
  let y = 0, page = 0;
  const total = Math.ceil(canvas.height / sliceH);
  while (y < canvas.height) {
    const h = Math.min(sliceH, canvas.height - y);
    const part = document.createElement('canvas');
    part.width = canvas.width; part.height = h;
    part.getContext('2d').drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (page) pdf.addPage();
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, h / pxPerPt);
    pdf.setFontSize(8); pdf.setTextColor(120);
    pdf.addImage(TILE, 'PNG', margin, pageH - margin - 1.2, 8, 8);
    pdf.text('perdoor.com · AI-read summary, check against the source documents · Page ' + (page + 1) + ' of ' + total, margin + 12, pageH - margin + 6);
    y += h; page += 1;
  }
  pdf.save(fileName);
}
