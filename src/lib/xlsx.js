// Builds a formatted Excel workbook (.xlsx) from a report's rows, in the browser.
// The rows are the same ones the report shows: a heading block, KPI lines, tables and notes.
// Dollar, percent and count text becomes real numbers with Excel formats, so the sheet can be used.

const NAVY = 'FF1E3A8A', NAVY_SOFT = 'FFEEF2FB', LINE = 'FFD9DEE8', MUTED = 'FF6B7280', INK = 'FF0B1220';
const TOTAL = /^(total|net operating income|effective gross income|total \/ avg|max loan)/i;

// "$1,234" → 1234 with a $ format, "43.0%" → 0.43 with a % format, "1,210" → 1210. Anything else stays text.
function cellValue(v) {
  if (typeof v === 'number') return { v, fmt: Number.isInteger(v) ? '#,##0' : '#,##0.00' };
  const s = String(v == null ? '' : v).trim().replace(/−/g, '-');
  let m = /^([+-])?\$([\d,]+)(\.\d+)?$/.exec(s);
  if (m) {
    const n = Number(m[2].replace(/,/g, '') + (m[3] || '')) * (m[1] === '-' ? -1 : 1);
    return { v: n, fmt: m[3] ? '$#,##0.00;-$#,##0.00' : '$#,##0;-$#,##0' };
  }
  m = /^([+-])?([\d,]*\.?\d+)%$/.exec(s);
  if (m) {
    const dec = (m[2].split('.')[1] || '').length;
    const n = Number(m[2].replace(/,/g, '')) / 100 * (m[1] === '-' ? -1 : 1);
    const base = '0' + (dec ? '.' + '0'.repeat(dec) : '') + '%';
    return { v: n, fmt: m[1] ? '+' + base + ';-' + base : base };
  }
  if (/^-?\d{1,3}(,\d{3})+$|^-?\d+$/.test(s) && s.length < 16) return { v: Number(s.replace(/,/g, '')), fmt: '#,##0' };
  return { v: s };
}

const looksLikeValue = (c) => typeof c === 'number' || /^[-+\u2212]?\$?[\d.,]+%?$/.test(String(c).trim());
const isHeaderRow = (row, next) => row.length > 1 && row.every((c) => typeof c === 'string' && c && !looksLikeValue(c)) && next && next.length === row.length && next.slice(1).some(looksLikeValue);
const MONEY_COL = /egi|noi|expense|income|rent|price|loan|value|debt|cost|\$/i;
const YEAR = /year|built|vintage/i;

export async function downloadXlsx(rows, { filename, title, name, facts, prepared, url }) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'perdoor.com';
  wb.created = new Date();
  const ws = wb.addWorksheet((title || 'Summary').replace(/[\\/*?:[\]]/g, '').slice(0, 31), { views: [{ showGridLines: false }], pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } } });
  const width = Math.max(4, ...rows.map((r) => r.length));
  ws.columns = Array.from({ length: width }, (_, i) => ({ width: i === 0 ? 36 : 17 }));
  const lastCol = width;
  let r = 1;
  const font = (o = {}) => ({ name: 'Calibri', size: 11, color: { argb: INK }, ...o });
  const merge = (row) => { try { ws.mergeCells(row, 1, row, lastCol); } catch (e) { /* already merged */ } };

  // Heading block
  ws.getCell(r, 1).value = 'perdoor · ' + (title || 'X-Ray');
  ws.getCell(r, 1).font = font({ size: 10, bold: true, color: { argb: NAVY } });
  r++;
  ws.getCell(r, 1).value = name || '';
  ws.getCell(r, 1).font = font({ size: 18, bold: true });
  ws.getRow(r).height = 26;
  r++;
  if (facts) { ws.getCell(r, 1).value = facts; ws.getCell(r, 1).font = font({ color: { argb: MUTED } }); r++; }
  if (prepared) { ws.getCell(r, 1).value = prepared; ws.getCell(r, 1).font = font({ bold: true }); r++; }
  ws.getCell(r, 1).value = 'Generated ' + new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  ws.getCell(r, 1).font = font({ size: 9, color: { argb: MUTED } });
  r += 2;

  // Skip the CSV's own title row (it repeats the name) and the trailing footer lines (re-added below).
  let body = rows.slice();
  if (body.length && /summary$/i.test(String(body[0][0])) && body[0].length <= 2) body = body.slice(1);
  body = body.filter((row) => !(row.length === 1 && /^(AI-read summary|Made with perdoor)/.test(String(row[0]))));

  let inTable = 0; // columns in the current table, 0 when not in one
  let heads = [];
  let firstBlock = true;
  for (let i = 0; i < body.length; i++) {
    const row = body[i], next = body[i + 1], prev = body[i - 1];
    if (!row.length || row.every((c) => c === '' || c == null)) { r++; inTable = 0; firstBlock = false; continue; }
    const sectionStart = !prev || !prev.length;

    // Section heading: a single cell that starts a block and is followed by more rows.
    if (row.length === 1 && sectionStart && next && next.length) {
      const c = ws.getCell(r, 1);
      c.value = String(row[0]);
      c.font = font({ size: 12, bold: true, color: { argb: NAVY } });
      for (let k = 1; k <= lastCol; k++) ws.getCell(r, k).border = { bottom: { style: 'medium', color: { argb: NAVY } } };
      r++;
      continue;
    }
    // A note or bullet: one long cell, wrapped across the sheet.
    if (row.length === 1 && typeof row[0] === 'string' && row[0].length > 40) {
      merge(r);
      const c = ws.getCell(r, 1);
      c.value = '•  ' + row[0];
      c.alignment = { wrapText: true, vertical: 'top' };
      c.font = font();
      ws.getRow(r).height = Math.max(18, Math.ceil(row[0].length / 120) * 15 + 3);
      r++;
      continue;
    }
    // Table heading row
    if (sectionStart && !firstBlock && isHeaderRow(row, next)) {
      inTable = row.length;
      heads = row;
      row.forEach((h, k) => {
        const c = ws.getCell(r, k + 1);
        c.value = h;
        c.font = font({ bold: true, color: { argb: 'FFFFFFFF' } });
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
        c.alignment = { horizontal: k ? 'right' : 'left', vertical: 'middle', wrapText: true };
      });
      ws.getRow(r).height = 20;
      r++;
      continue;
    }
    // Data rows (tables, KPI lines, key/value lines)
    const strong = !!inTable && TOTAL.test(String(row[0]));
    const kpi = !inTable && row.length === 3;
    for (let k = 0; k < row.length; k++) {
      const val = row[k];
      const c = ws.getCell(r, k + 1);
      let { v, fmt } = k === 0 ? { v: val } : cellValue(val);
      // Plain numbers under a money heading (EGI, NOI, rent…) or next to a money label get a dollar format.
      if (typeof val === 'number' && (inTable ? MONEY_COL.test(String(heads[k] || '')) || MONEY_COL.test(String(heads[0] || '')) : MONEY_COL.test(String(row[0])) && !/units|sf|count/i.test(String(row[0])))) fmt = '$#,##0;-$#,##0';
      if (k > 0 && YEAR.test(String(row[0])) && typeof v === 'number' && v > 1700 && v < 2200) fmt = '0';
      const longText = k > 0 && typeof v === 'string' && v.length > 34;
      if (longText) {
        try { ws.mergeCells(r, k + 1, r, lastCol); } catch (e) { /* ignore */ }
        ws.getRow(r).height = Math.max(18, Math.ceil(v.length / ((lastCol - k) * 15)) * 15 + 3);
      }
      c.value = v;
      if (fmt) c.numFmt = fmt;
      c.font = font({ bold: strong || (kpi && k === 1) || (firstBlock && k === 0), color: { argb: kpi && k === 2 ? MUTED : INK }, italic: kpi && k === 2 });
      c.alignment = longText ? { horizontal: 'left', vertical: 'top', wrapText: true } : { horizontal: k === 0 ? 'left' : (inTable ? 'right' : (kpi && k === 1 ? 'right' : 'left')), vertical: longText ? 'top' : 'middle' };
      if (inTable) {
        c.border = { bottom: { style: 'thin', color: { argb: LINE } } };
        if (strong) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_SOFT } };
      }
      if (longText) {
        const lab = ws.getCell(r, 1);
        lab.alignment = { horizontal: 'left', vertical: 'top' };
        lab.font = font({ bold: true });
        break;
      }
    }
    r++;
  }

  // Footer and disclaimer
  r++;
  merge(r);
  ws.getCell(r, 1).value = 'AI-read summary. Check every figure against the source document. For general information only: not an appraisal, valuation, loan quote or investment, legal or tax advice.';
  ws.getCell(r, 1).font = font({ size: 9, italic: true, color: { argb: MUTED } });
  ws.getCell(r, 1).alignment = { wrapText: true };
  ws.getRow(r).height = 28;
  r++;
  ws.getCell(r, 1).value = url ? { text: 'Made with perdoor.com · open this report', hyperlink: url } : { text: 'Made with perdoor.com', hyperlink: 'https://perdoor.com' };
  ws.getCell(r, 1).font = font({ size: 9, color: { argb: NAVY }, underline: true });

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
