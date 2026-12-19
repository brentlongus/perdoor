import { MODEL_INPUTS } from './features.js';
import { DISC_LEAD, DISC_LEGAL, DISC_LINE, TAGLINE, TAGLINE_WEB } from './disclaimer.js';
// Builds a formatted Excel workbook (.xlsx) from a report, in the browser, with live formulas.
// Totals, per-door figures, ratios, loan sizing and value grids are Excel formulas tied to the
// numbers above them, so changing an input (blue on yellow) updates the sheet.

const NAVY = 'FF1E3A8A', NAVY_SOFT = 'FFEEF2FB', LINE = 'FFD9DEE8', MUTED = 'FF6B7280', INK = 'FF0B1220';
const INPUT_FILL = 'FFFFF8DC', INPUT_FONT = 'FF1D4ED8';
const TOTAL = /^(total|net operating income|effective gross income|loan amount|12-month total)/i;
const MONEY_COL = /egi|noi|expense|income|rent|price|loan|value|debt|cost|\$/i;
const YEAR = /year|built|vintage/i;
const USD = '$#,##0;($#,##0)', USD2 = '$#,##0.00;($#,##0.00)', PCT1 = '0.0%;(0.0%)', PCT2 = '0.00%;(0.00%)', X2 = '0.00"x"';

const colL = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const A = (r, c, abs) => (abs ? '$' + colL(c) + '$' + r : colL(c) + r);

// "$1,234" → 1234 with a $ format, "43.0%" → 0.43 with a % format, "1,210" → 1210. Anything else stays text.
function cellValue(v) {
  if (typeof v === 'number') return { v, fmt: Number.isInteger(v) ? '#,##0' : '#,##0.00' };
  const s = String(v == null ? '' : v).trim().replace(/−/g, '-');
  let m = /^\(\$([\d,]+)(\.\d+)?\)$/.exec(s);
  if (m) return { v: -Number(m[1].replace(/,/g, '') + (m[2] || '')), fmt: m[2] ? USD2 : USD };
  m = /^\(([\d,]*\.?\d+)%\)$/.exec(s);
  if (m) { const dec = (m[1].split('.')[1] || '').length; const base = '0' + (dec ? '.' + '0'.repeat(dec) : '') + '%'; return { v: -Number(m[1].replace(/,/g, '')) / 100, fmt: base + ';(' + base + ')' }; }
  m = /^([+-])?\$([\d,]+)(\.\d+)?$/.exec(s);
  if (m) return { v: Number(m[2].replace(/,/g, '') + (m[3] || '')) * (m[1] === '-' ? -1 : 1), fmt: m[3] ? USD2 : USD };
  m = /^([+-])?([\d,]*\.?\d+)%$/.exec(s);
  if (m) {
    const dec = (m[2].split('.')[1] || '').length;
    const base = '0' + (dec ? '.' + '0'.repeat(dec) : '') + '%';
    return { v: Number(m[2].replace(/,/g, '')) / 100 * (m[1] === '-' ? -1 : 1), fmt: m[1] ? '+' + base + ';-' + base : base + ';(' + base + ')' };
  }
  if (/^-?\d{1,3}(,\d{3})+$|^-?\d+$/.test(s) && s.length < 16) return { v: Number(s.replace(/,/g, '')), fmt: '#,##0' };
  return { v: s };
}
const looksLikeValue = (c) => typeof c === 'number' || /^[-+−]?\$?[\d.,]+%?$/.test(String(c).trim());
const isHeaderRow = (row, next) => row.length > 1 && row.every((c) => typeof c === 'string' && c && !looksLikeValue(c)) && next && next.length === row.length && next.slice(1).some(looksLikeValue);

export async function downloadXlsx(rows, { filename, title, name, facts, prepared, url, extras = {} }) {
  const mod = await import('exceljs');
  const ExcelJS = mod.default || mod;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'perdoor.com';
  wb.created = new Date();
  wb.calcProperties = { fullCalcOnLoad: true };
  const ws = wb.addWorksheet((title || 'Summary').replace(/[\\/*?:[\]]/g, '').slice(0, 31), { views: [{ showGridLines: false }], pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } } });
  const width = Math.max(5, ...rows.map((x) => x.length));
  ws.columns = Array.from({ length: width }, (_, i) => ({ width: i === 0 ? 36 : 17 }));
  const lastCol = width;
  let r = 1;
  const font = (o = {}) => ({ name: 'Calibri', size: 11, color: { argb: INK }, ...o });
  const merge = (row, from = 1) => { try { ws.mergeCells(row, from, row, lastCol); } catch (e) { /* already merged */ } };
  const numAt = (row, col) => { const v = ws.getCell(row, col).value; if (typeof v === 'number') return v; if (v && typeof v === 'object' && typeof v.result === 'number') return v.result; return null; };
  const setF = (row, col, formula, fmt, result) => {
    const c = ws.getCell(row, col);
    const keep = result !== undefined ? result : numAt(row, col);
    c.value = { formula, ...(keep != null && isFinite(keep) ? { result: keep } : {}) };
    if (fmt) c.numFmt = fmt;
    return c;
  };
  const asInput = (c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INPUT_FILL } }; c.font = font({ color: { argb: INPUT_FONT }, bold: true }); };
  const markIn = (row, col) => { const c = ws.getCell(row, col); if (typeof c.value === 'number') { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INPUT_FILL } }; c.font = font({ color: { argb: INPUT_FONT } }); } };
  const info = {}; // label (lower case) → absolute address of its value, for the heading block
  const kpiRows = [];
  const tables = [];
  let table = null;

  const section = (text) => {
    const c = ws.getCell(r, 1);
    c.value = text;
    c.font = font({ size: 12, bold: true, color: { argb: NAVY } });
    for (let k = 1; k <= lastCol; k++) ws.getCell(r, k).border = { bottom: { style: 'medium', color: { argb: NAVY } } };
    r++;
  };
  const headRow = (heads) => {
    heads.forEach((h, k) => {
      const c = ws.getCell(r, k + 1);
      c.value = h;
      c.font = font({ bold: true, color: { argb: 'FFFFFFFF' } });
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
      c.alignment = { horizontal: k ? 'right' : 'left', vertical: 'middle', wrapText: true };
    });
    ws.getRow(r).height = 20;
    r++;
  };
  const labelRow = (label, bold) => { const c = ws.getCell(r, 1); c.value = label; c.font = font({ bold: !!bold }); return c; };
  const lineBorder = (row, n) => { for (let k = 1; k <= n; k++) ws.getCell(row, k).border = { bottom: { style: 'thin', color: { argb: LINE } } }; };
  const shade = (row, n) => { for (let k = 1; k <= n; k++) { const c = ws.getCell(row, k); c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_SOFT } }; c.font = font({ bold: true }); } };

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
  ws.getCell(r, 1).value = 'Generated ' + new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '. Blue cells on yellow are inputs you can change; totals and ratios are live formulas.';
  ws.getCell(r, 1).font = font({ size: 9, color: { argb: MUTED } });
  r += 2;

  let body = rows.slice();
  if (body.length && /summary$/i.test(String(body[0][0])) && body[0].length <= 2) body = body.slice(1);
  body = body.filter((row) => !(row.length === 1 && [DISC_LINE, TAGLINE, TAGLINE_WEB].includes(String(row[0]))));

  // A monthly T12 table gets a 12-month total row written right under it.
  const closeTable = () => {
    if (!table) return;
    if (/^month$/i.test(String(table.heads[0])) && /noi/i.test(String(table.heads[3] || '')) && table.rows.length) {
      const a = table.rows[0].r, z = table.rows[table.rows.length - 1].r;
      labelRow('12-month total', true);
      for (const k of [2, 3, 4]) { const c = setF(r, k, `SUM(${colL(k)}${a}:${colL(k)}${z})`, USD, null); c.alignment = { horizontal: 'right' }; }
      shade(r, 4);
      r++;
    }
    tables.push(table);
    table = null;
  };

  let firstBlock = true;
  for (let i = 0; i < body.length; i++) {
    const row = body[i], next = body[i + 1], prev = body[i - 1];
    if (!row.length || row.every((c) => c === '' || c == null)) { closeTable(); r++; firstBlock = false; continue; }
    const sectionStart = !prev || !prev.length;
    if (row.length === 1 && sectionStart && next && next.length) { closeTable(); section(String(row[0])); continue; }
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
    if (sectionStart && !firstBlock && isHeaderRow(row, next)) { closeTable(); table = { heads: row, rows: [] }; headRow(row); continue; }

    const inTable = !!table;
    const heads = table ? table.heads : [];
    const strong = inTable && TOTAL.test(String(row[0]));
    const kpi = !inTable && !firstBlock && row.length === 3;
    for (let k = 0; k < row.length; k++) {
      const val = row[k];
      const c = ws.getCell(r, k + 1);
      let { v, fmt } = k === 0 ? { v: val } : cellValue(val);
      if (typeof val === 'number' && (inTable ? MONEY_COL.test(String(heads[k] || '')) : MONEY_COL.test(String(row[0])) && !/units|sf|count/i.test(String(row[0])))) fmt = USD;
      if (k > 0 && YEAR.test(String(row[0])) && typeof v === 'number' && v > 1700 && v < 2200) fmt = '0';
      const longText = k > 0 && typeof v === 'string' && v.length > 34;
      if (longText) { merge(r, k + 1); ws.getRow(r).height = Math.max(18, Math.ceil(v.length / ((lastCol - k) * 15)) * 15 + 3); }
      c.value = v;
      if (fmt) c.numFmt = fmt;
      c.font = font({ bold: strong || (kpi && k === 1) || (firstBlock && k === 0), color: { argb: kpi && k === 2 ? MUTED : INK }, italic: kpi && k === 2 });
      c.alignment = longText ? { horizontal: 'left', vertical: 'top', wrapText: true } : { horizontal: k === 0 ? 'left' : (inTable ? 'right' : (kpi && k === 1 ? 'right' : 'left')), vertical: 'middle' };
      if (inTable) {
        c.border = { bottom: { style: 'thin', color: { argb: LINE } } };
        if (strong) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_SOFT } };
      }
      if (longText) { const lab = ws.getCell(r, 1); lab.alignment = { horizontal: 'left', vertical: 'top' }; lab.font = font({ bold: true }); break; }
    }
    if (inTable) table.rows.push({ label: String(row[0]), r });
    else if (firstBlock) info[String(row[0]).toLowerCase()] = A(r, 2, true);
    else if (kpi || row.length === 2) kpiRows.push({ label: String(row[0]), r });
    r++;
  }
  closeTable();

  // The unit count, for per-door formulas: the heading block's Units line, or a KPI line called Units.
  const unitsKpi = kpiRows.find((k) => /^units$/i.test(k.label) && numAt(k.r, 2) != null);
  const unitsRef = info.units && typeof ws.getCell(info.units.replace(/\$/g, '')).value === 'number' ? info.units : unitsKpi ? A(unitsKpi.r, 2, true) : null;

  // ---- Formulas for the report's own tables ----
  for (const t of tables) {
    const h0 = String(t.heads[0]);
    const find = (re) => t.rows.find((x) => re.test(x.label));
    if (/^line item/i.test(h0)) { // T12 income and expense lines
      const egi = find(/^effective gross income/i), opx = find(/^total operating expenses/i), noi = find(/^net operating income/i);
      if (!(egi && opx && noi)) continue;
      const inc = t.rows.filter((x) => x.r < egi.r), exp = t.rows.filter((x) => x.r > egi.r && x.r < opx.r);
      if (inc.length) setF(egi.r, 2, `SUM(B${inc[0].r}:B${inc[inc.length - 1].r})`, USD);
      if (exp.length) setF(opx.r, 2, `SUM(B${exp[0].r}:B${exp[exp.length - 1].r})`, USD);
      setF(noi.r, 2, `B${egi.r}-B${opx.r}`, USD);
      for (const x of [...inc, ...exp]) markIn(x.r, 2);
      for (const x of t.rows) {
        if (unitsRef) setF(x.r, 3, `IF(${unitsRef}>0,B${x.r}/${unitsRef},"")`, USD);
        setF(x.r, 4, `IF($B$${egi.r}=0,"",B${x.r}/$B$${egi.r})`, PCT1);
      }
      for (const k of kpiRows) { // headline lines that repeat these totals
        const v = numAt(k.r, 2);
        const same = (row) => v != null && Math.abs(v - (numAt(row, 2) ?? NaN)) < 1.5;
        if (/^effective gross income/i.test(k.label) && same(egi.r)) setF(k.r, 2, `B${egi.r}`, USD);
        if (/^operating expenses$/i.test(k.label) && same(opx.r)) setF(k.r, 2, `B${opx.r}`, USD);
        if (/^noi \(last 12/i.test(k.label) && same(noi.r)) setF(k.r, 2, `B${noi.r}`, USD);
        if (/^expense ratio/i.test(k.label)) setF(k.r, 2, `IF(B${egi.r}=0,"",B${opx.r}/B${egi.r})`, PCT1);
        if (/^noi margin/i.test(k.label)) setF(k.r, 2, `IF(B${egi.r}=0,"",B${noi.r}/B${egi.r})`, PCT1);
      }
    } else if (/^month$/i.test(h0) && /noi/i.test(String(t.heads[3] || ''))) { // monthly T12: NOI = EGI − expenses
      for (const x of t.rows) { setF(x.r, 4, `B${x.r}-C${x.r}`, USD); markIn(x.r, 2); markIn(x.r, 3); }
    } else if (/^floor plan/i.test(h0)) { // rent roll mix: B units, C avg SF, D occupied, E in-place, F in-place/SF, G market, H market/SF, I loss to lease
      const plans = t.rows.filter((x) => !/^total/i.test(x.label));
      const tot = find(/^total/i);
      const all = (c) => plans.every((x) => numAt(x.r, c) != null);
      for (const x of plans) {
        for (const c of [2, 3, 4, 5, 7]) markIn(x.r, c);
        if (numAt(x.r, 5) != null && numAt(x.r, 3) != null) setF(x.r, 6, `IF(C${x.r}=0,"",E${x.r}/C${x.r})`, USD2);
        if (numAt(x.r, 7) != null && numAt(x.r, 3) != null) setF(x.r, 8, `IF(C${x.r}=0,"",G${x.r}/C${x.r})`, USD2);
        if (numAt(x.r, 7) != null && numAt(x.r, 5) != null) setF(x.r, 9, `IF(G${x.r}=0,"",(G${x.r}-E${x.r})/G${x.r})`, PCT1);
      }
      if (tot && plans.length) {
        const a = plans[0].r, z = plans[plans.length - 1].r, rg = (c) => `${c}${a}:${c}${z}`, T = tot.r;
        const put = (c, f, fmt) => { setF(T, c, f, fmt).font = font({ bold: true }); };
        if (all(2)) put(2, `SUM(${rg('B')})`, '#,##0');
        if (all(4)) put(4, `SUM(${rg('D')})`, '#,##0');
        if (all(2) && all(3)) put(3, `SUMPRODUCT(${rg('B')},${rg('C')})/SUM(${rg('B')})`, '#,##0');
        if (all(4) && all(5)) put(5, `SUMPRODUCT(${rg('D')},${rg('E')})/SUM(${rg('D')})`, USD);
        if (all(2) && all(7)) put(7, `SUMPRODUCT(${rg('B')},${rg('G')})/SUM(${rg('B')})`, USD);
        if (all(3) && all(4) && all(5)) put(6, `SUMPRODUCT(${rg('D')},${rg('E')})/SUMPRODUCT(${rg('D')},${rg('C')})`, USD2);
        if (all(2) && all(3) && all(7)) put(8, `SUMPRODUCT(${rg('B')},${rg('G')})/SUMPRODUCT(${rg('B')},${rg('C')})`, USD2);
        if (all(4) && all(5) && all(7)) put(9, `SUMPRODUCT(${rg('D')},${rg('G')}-${rg('E')})/SUMPRODUCT(${rg('D')},${rg('G')})`, PCT1);
      }
    } else if (/^lease expirations?/i.test(h0) || (t.heads.length === 2 && /lease/i.test(h0))) {
      // (expirations are a simple list)
    } else if (/^item$/i.test(h0) && /pro forma/i.test(String(t.heads[1] || ''))) { // OM pro forma vs actual
      for (const x of t.rows) {
        const b = numAt(x.r, 2), c = numAt(x.r, 3), g = ws.getCell(x.r, 4).value;
        if (b == null || c == null || !c) continue;
        markIn(x.r, 2); markIn(x.r, 3);
        if (/pts$/.test(String(g))) setF(x.r, 4, `(B${x.r}-C${x.r})*100`, '+0.0" pts";-0.0" pts"', (b - c) * 100);
        else if (typeof g === 'number') setF(x.r, 4, `B${x.r}/C${x.r}-1`, '+0.0%;-0.0%');
      }
    }
  }

  // Rent roll headline lines, tied to the unit mix totals.
  const mix = tables.find((t) => /^floor plan/i.test(String(t.heads[0])));
  const mixTot = mix && mix.rows.find((x) => /^total/i.test(x.label));
  if (mixTot) {
    const T = mixTot.r;
    const plans = mix.rows.filter((x) => !/^total/i.test(x.label));
    const a = plans[0].r, z = plans[plans.length - 1].r;
    for (const k of kpiRows) {
      const v = numAt(k.r, 2);
      const tie = (col) => v != null && Math.abs(v - (numAt(T, col) ?? NaN)) < 1.5;
      if (/^units$/i.test(k.label) && tie(2)) setF(k.r, 2, `B${T}`, '#,##0');
      if (/^physical occupancy/i.test(k.label)) setF(k.r, 2, `IF(B${T}=0,"",D${T}/B${T})`, PCT1);
      if (/^avg in-place rent/i.test(k.label) && tie(5)) setF(k.r, 2, `E${T}`, USD);
      if (/^avg market rent/i.test(k.label) && tie(7)) setF(k.r, 2, `G${T}`, USD);
      if (/^loss to lease/i.test(k.label)) setF(k.r, 2, `I${T}`, PCT1);
      if (/^in-place rent$/i.test(k.label)) setF(k.r, 2, `SUMPRODUCT(D${a}:D${z},E${a}:E${z})`, USD);
    }
  }
  // OM headline lines: price per door and per SF.
  const price = info['asking price'];
  for (const k of kpiRows) {
    if (price && unitsRef && /^price per door/i.test(k.label)) setF(k.r, 2, `IF(${unitsRef}=0,"",${price}/${unitsRef})`, USD);
    if (price && info['rentable sf'] && /^price per sf/i.test(k.label)) setF(k.r, 2, `IF(${info['rentable sf']}=0,"",${price}/${info['rentable sf']})`, USD2);
  }

  // ---- Extra sections with formulas: underwriting (OM), cap rate grid and loan sizing (T12) ----
  if (extras.uw) {
    const u = extras.uw;
    r++;
    section('Your underwriting');
    let U = unitsRef;
    if (!U) { labelRow('Units'); const c = ws.getCell(r, 2); c.value = u.units || 0; c.numFmt = '#,##0'; asInput(c); U = A(r, 2, true); r++; }
    const input = (l, v, f) => { labelRow(l); const c = ws.getCell(r, 2); c.value = Number(v) || 0; c.numFmt = f; asInput(c); c.alignment = { horizontal: 'right' }; lineBorder(r, 2); const ref = A(r, 2, true); r++; return ref; };
    const R = input('Rent per unit / mo', u.r, USD), V = input('Vacancy + credit loss', u.v / 100, PCT1), O = input('Other income / door / mo', u.o, USD), E = input('Expenses / door / yr', u.e, USD), C = input('Your cap rate', u.c / 100, PCT2);
    const out = (l, f, fmt, bold) => { labelRow(l, bold); const c = setF(r, 2, f, fmt, null); c.font = font({ bold: !!bold }); c.alignment = { horizontal: 'right' }; lineBorder(r, 2); const ref = A(r, 2, true); r++; return ref; };
    const NOI = out('Your NOI', `${R}*${U}*12*(1-${V})+${O}*${U}*12-${E}*${U}`, USD, true);
    const VAL = out('Value at your cap', `IF(${C}=0,"",${NOI}/${C})`, USD, true);
    out('Value per door', `IF(${U}=0,"",${VAL}/${U})`, USD);
    if (price) out('Vs. asking price', `IF(${price}=0,"",${VAL}/${price}-1)`, '+0.0%;-0.0%');
  }

  // T12 underwriting: reported vs. your line items (yours are inputs), reserves, NOI, then value at each cap rate.
  if (extras.t12uw) {
    const g = extras.t12uw;
    r++;
    section('Your underwriting');
    const U0 = unitsRef || null;
    const anyMo = g.inc.some((x) => x.mo);
    headRow(['Line item', g.startLabel === 'T12' ? 'T12' : g.startLabel + ' annualized', 'Yours', g.pctRows ? '% of GPR' : ''].concat(anyMo ? ['Yours / mo'].concat(U0 ? ['Per door / mo'] : []) : []));
    const W = g.pctRows ? 4 : 3;
    const gprRefs = [];
    const lineRow = (x) => {
      labelRow(x.name);
      const a = ws.getCell(r, 2); a.value = x.t; a.numFmt = USD; a.alignment = { horizontal: 'right' };
      if (x.p != null && gprRefs.length) {
        // Deductions: your % of GPR is the input; the dollars follow your GPR.
        const d = ws.getCell(r, 4); d.value = x.p; d.numFmt = PCT1; asInput(d); d.alignment = { horizontal: 'right' };
        setF(r, 3, `-D${r}*(${gprRefs.join('+')})`, USD, null).alignment = { horizontal: 'right' };
      } else {
        const b = ws.getCell(r, 3); b.value = x.y; b.numFmt = USD; asInput(b); b.alignment = { horizontal: 'right' };
        if (x.gpr) gprRefs.push(`C${r}`);
      }
      if (x.mo) {
        // Reference: your annual other income ÷ 12, and per door.
        const m = setF(r, 5, `C${r}/12`, USD, null); m.font = font({ color: { argb: MUTED } }); m.alignment = { horizontal: 'right' };
        if (U0) { const q = setF(r, 6, `IF(${U0}=0,"",C${r}/12/${U0})`, USD, null); q.font = font({ color: { argb: MUTED } }); q.alignment = { horizontal: 'right' }; }
      }
      lineBorder(r, W); r++;
    };
    const total = (label, f2, f3, bold) => {
      labelRow(label, bold);
      for (const [k, f] of [[2, f2], [3, f3]]) { const c = setF(r, k, f, USD, null); c.alignment = { horizontal: 'right' }; if (bold) c.font = font({ bold: true }); }
      lineBorder(r, 3); const at = r; r++; return at;
    };
    const i0 = r; g.inc.forEach(lineRow); const i1 = r - 1;
    const EGI = total('Effective gross income', g.inc.length ? `SUM(B${i0}:B${i1})` : '0', g.inc.length ? `SUM(C${i0}:C${i1})` : '0', true);
    const e0 = r; g.exp.forEach(lineRow); const e1 = r - 1;
    let U = unitsRef;
    if (!U && g.units) { labelRow('Units'); const c = ws.getCell(r, 3); c.value = g.units; c.numFmt = '#,##0'; asInput(c); U = A(r, 3, true); lineBorder(r, 3); r++; }
    labelRow(U ? 'Reserves per door / yr' : 'Reserves per year'); const rc = ws.getCell(r, 3); rc.value = g.resDoor || 0; rc.numFmt = USD; asInput(rc); rc.alignment = { horizontal: 'right' }; const RES = A(r, 3, true); lineBorder(r, 3); r++;
    labelRow('Replacement reserves'); ws.getCell(r, 2).value = 0; ws.getCell(r, 2).numFmt = USD; setF(r, 3, U ? `${RES}*${U}` : RES, USD, null).alignment = { horizontal: 'right' }; const resRow = r; lineBorder(r, 3); r++;
    labelRow(U ? 'Expense adjustment per door / yr (minus = savings)' : 'Expense adjustment per year (minus = savings)'); const ac = ws.getCell(r, 3); ac.value = g.adjDoor || 0; ac.numFmt = USD; asInput(ac); ac.alignment = { horizontal: 'right' }; const ADJ = A(r, 3, true); lineBorder(r, 3); r++;
    labelRow('Expense adjustment'); ws.getCell(r, 2).value = 0; ws.getCell(r, 2).numFmt = USD; setF(r, 3, U ? `${ADJ}*${U}` : ADJ, USD, null).alignment = { horizontal: 'right' }; const adjRow = r; lineBorder(r, 3); r++;
    const OPEX = total('Total operating expenses', g.exp.length ? `SUM(B${e0}:B${e1})` : '0', (g.exp.length ? `SUM(C${e0}:C${e1})+` : '') + `C${resRow}+C${adjRow}`, true);
    const NOI = total('Net operating income', `B${EGI}-B${OPEX}`, `C${EGI}-C${OPEX}`, true);
    r++;
    headRow(['Cap rate', 'Value at reported NOI', 'Value at your NOI']);
    for (const cap of g.caps) {
      const cc = ws.getCell(r, 1); cc.value = cap / 100; cc.numFmt = PCT2; asInput(cc); cc.alignment = { horizontal: 'left' };
      setF(r, 2, `IF($A${r}=0,"",$B$${NOI}/$A${r})`, USD, null).alignment = { horizontal: 'right' };
      setF(r, 3, `IF($A${r}=0,"",$C$${NOI}/$A${r})`, USD, null).alignment = { horizontal: 'right' };
      lineBorder(r, 3); r++;
    }
  }

  if (extras.cap && extras.cap.caps && extras.cap.caps.length) {
    const g = extras.cap;
    r++;
    section('Value at cap rate');
    labelRow('NOI');
    const noiRow = r;
    g.cols.forEach((c, k) => { const cell = ws.getCell(r, k + 2); cell.value = Math.round(c.noi); cell.numFmt = USD; asInput(cell); cell.alignment = { horizontal: 'right' }; });
    r++;
    headRow(['Cap rate', ...g.cols.map((c) => c.label)]);
    for (const cap of g.caps) {
      const cc = ws.getCell(r, 1); cc.value = cap / 100; cc.numFmt = PCT2; asInput(cc); cc.alignment = { horizontal: 'left' };
      g.cols.forEach((c, k) => setF(r, k + 2, `IF($A${r}=0,"",${colL(k + 2)}$${noiRow}/$A${r})`, USD, null).alignment = { horizontal: 'right' });
      lineBorder(r, g.cols.length + 1);
      r++;
    }
  }

  if (extras.loan) {
    const L = extras.loan;
    r++;
    section('Loan sizing');
    const line = (label, write, bold) => { labelRow(label, bold); const c = write(r); c.alignment = { horizontal: 'right' }; if (bold) c.font = font({ bold: true }); lineBorder(r, 2); const ref = A(r, 2, true); r++; return ref; };
    const input = (label, v, fmt) => line(label, (rr) => { const c = ws.getCell(rr, 2); c.value = v; if (fmt) c.numFmt = fmt; asInput(c); return c; });
    const calc = (label, f, fmt, bold) => line(label, (rr) => setF(rr, 2, f, fmt, null), bold);
    const NOI = input('NOI (' + String(L.basisLabel || 'trailing 12 months').toLowerCase() + ')', Math.round(L.noi), USD);
    const U = input('Units', L.units || 0, '#,##0');
    const T = input('10-yr Treasury', (L.base || 0) / 100, PCT2);
    const S = input('Spread over the 10-year', (L.spread || 0) / 100, PCT2);
    const RATE = calc('Interest rate', `${T}+${S}`, PCT2);
    const IO = input('Interest only? (Yes / No)', L.io ? 'Yes' : 'No');
    const YRS = input('Amortization (years)', Number(L.yrs) || 30, '0');
    const K = calc('Loan constant', `IF(${IO}="Yes",${RATE},PMT(${RATE}/12,${YRS}*12,-1)*12)`, PCT2);
    const BY = input('Size by (DSCR / Debt yield)', L.by === 'dy' ? 'Debt yield' : 'DSCR');
    const D = input('Min DSCR', Number(L.d) || 0, X2);
    const DY = input('Min debt yield', (Number(L.y) || 0) / 100, PCT1);
    const BD = calc('Max loan by DSCR', `IF(OR(${D}=0,${K}=0),"",${NOI}/${D}/${K})`, USD);
    const BYY = calc('Max loan by debt yield', `IF(${DY}=0,"",${NOI}/${DY})`, USD);
    const LOAN = calc('Loan amount', `IF(${BY}="Debt yield",${BYY},${BD})`, USD, true);
    calc('Loan per door', `IF(${U}=0,"",${LOAN}/${U})`, USD, true);
    const DS = calc('Annual debt service', `${LOAN}*${K}`, USD);
    calc('DSCR at this loan', `IF(${DS}=0,"",${NOI}/${DS})`, X2);
    calc('Debt yield at this loan', `IF(${LOAN}=0,"",${NOI}/${LOAN})`, PCT1);
    calc('Cash flow after debt service', `${NOI}-${DS}`, USD);
    // Compare with the current loan balance (left blank if none was entered).
    const CB = input('Current loan balance', L.cb ? Math.round(L.cb) : null, USD);
    const vsRow = r;
    calc('New loan less current balance', `IF(${CB}="","",${LOAN}-${CB})`, '$#,##0;[Red]-$#,##0', true);
    ws.addConditionalFormatting({ ref: 'B' + vsRow, rules: [
      { type: 'expression', formulae: [`AND(${CB}<>"",B${vsRow}>=0)`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFE3F5E9' } } } },
      { type: 'expression', formulae: [`AND(${CB}<>"",B${vsRow}<0)`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFBE4E1' } } } },
    ] });
    if (L.ltv && L.ltv.length) {
      r++;
      ws.getCell(r, 1).value = 'Loan to value';
      ws.getCell(r, 1).font = font({ bold: true, color: { argb: NAVY } });
      r++;
      headRow(['Scenario', 'Cap rate', 'Value', 'Value per door', 'LTV']);
      for (const sc of L.ltv) {
        ws.getCell(r, 1).value = sc.name;
        const c = ws.getCell(r, 2); c.value = (sc.cap || 0) / 100; c.numFmt = PCT2; asInput(c); c.alignment = { horizontal: 'right' };
        setF(r, 3, `IF($B${r}=0,"",${NOI}/$B${r})`, USD, null).alignment = { horizontal: 'right' };
        setF(r, 4, `IF(OR(${U}=0,C${r}=""),"",C${r}/${U})`, USD, null).alignment = { horizontal: 'right' };
        setF(r, 5, `IF(OR(C${r}="",C${r}=0),"",${LOAN}/C${r})`, PCT1, null).alignment = { horizontal: 'right' };
        lineBorder(r, 5);
        r++;
      }
    }
    if (L.grid && L.grid.spreads && L.grid.spreads.length) {
      const dy = L.by === 'dy';
      r++;
      ws.getCell(r, 1).value = 'Loan amount sensitivity';
      ws.getCell(r, 1).font = font({ bold: true, color: { argb: NAVY } });
      r++;
      headRow(['Spread', 'Rate', ...L.grid.mins.map(() => '')]);
      const minRow = r - 1; // the column heads hold the DSCR or debt yield as numbers
      L.grid.mins.forEach((m, k) => { const c = ws.getCell(minRow, k + 3); c.value = dy ? m / 100 : m; c.numFmt = dy ? '0.0%" debt yield"' : '0.00"x DSCR"'; });
      for (const sp of L.grid.spreads) {
        const a = ws.getCell(r, 1); a.value = sp / 100; a.numFmt = PCT2; asInput(a); a.alignment = { horizontal: 'left' };
        setF(r, 2, `${T}+$A${r}`, PCT2, null).alignment = { horizontal: 'right' };
        L.grid.mins.forEach((m, k) => {
          const col = colL(k + 3);
          const f = dy ? `IF(${col}$${minRow}=0,"",${NOI}/${col}$${minRow})` : `IF(${col}$${minRow}=0,"",${NOI}/${col}$${minRow}/IF(${IO}="Yes",$B${r},PMT($B${r}/12,${YRS}*12,-1)*12))`;
          setF(r, k + 3, f, USD, null).alignment = { horizontal: 'right' };
        });
        lineBorder(r, L.grid.mins.length + 2);
        r++;
      }
      // Shade the grid against the current loan balance: green covers it, red falls short.
      const g0 = r - L.grid.spreads.length, g1 = r - 1, last = colL(L.grid.mins.length + 2);
      ws.addConditionalFormatting({ ref: `C${g0}:${last}${g1}`, rules: [
        { type: 'expression', formulae: [`AND(ISNUMBER(${CB}),${CB}>0,ISNUMBER(C${g0}),C${g0}>=${CB})`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFE3F5E9' } } } },
        { type: 'expression', formulae: [`AND(ISNUMBER(${CB}),${CB}>0,ISNUMBER(C${g0}),C${g0}<${CB})`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFBE4E1' } } } },
      ] });
    }
  }

  // Footer and disclaimer
  r++;
  merge(r);
  ws.getCell(r, 1).value = DISC_LEAD + ' ' + DISC_LEGAL;
  ws.getCell(r, 1).font = font({ size: 9, italic: true, color: { argb: MUTED } });
  ws.getCell(r, 1).alignment = { wrapText: true };
  ws.getRow(r).height = 28;
  r++;
  ws.getCell(r, 1).value = url ? { text: TAGLINE + ' · Open this report online', hyperlink: url } : { text: TAGLINE_WEB, hyperlink: 'https://perdoor.com' };
  ws.getCell(r, 1).font = font({ size: 9, color: { argb: NAVY }, underline: true });

  // OM: an "Executive summary" sheet with the deal in the OM's own terms.
  const X = extras.exec;
  if (X) {
    const es = wb.addWorksheet('Executive summary', { views: [{ showGridLines: false }], pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    es.columns = [{ width: 22 }, { width: 90 }];
    let q = 1;
    const put = (a, b, o = {}) => { const c1 = es.getCell(q, 1), c2 = es.getCell(q, 2); c1.value = a; c2.value = b; c1.font = font({ color: { argb: o.k || '6B7280' }, bold: !!o.bold }); c2.font = font({ bold: !!o.bold2, size: o.size || 11 }); c1.alignment = { vertical: 'top' }; c2.alignment = { wrapText: true, vertical: 'top' }; q++; };
    const head = (t) => { q++; const c = es.getCell(q, 1); c.value = t.toUpperCase(); c.font = font({ bold: true, color: { argb: NAVY }, size: 10 }); es.mergeCells(q, 1, q, 2); q++; };
    const c0 = es.getCell(q, 1); c0.value = name || 'Executive summary'; c0.font = font({ bold: true, size: 15 }); es.mergeCells(q, 1, q, 2); q++;
    if (facts) { const c = es.getCell(q, 1); c.value = facts; c.font = font({ color: { argb: '6B7280' } }); es.mergeCells(q, 1, q, 2); q++; }
    if (X.summary) { head('Executive summary'); const c = es.getCell(q, 1); c.value = X.summary; c.alignment = { wrapText: true, vertical: 'top' }; c.font = font(); es.mergeCells(q, 1, q, 2); es.getRow(q).height = Math.min(200, 16 * Math.ceil(X.summary.length / 110) + 6); q++; }
    if (X.highlights && X.highlights.length) { head('Investment highlights'); X.highlights.forEach((t) => put('•', t)); }
    if (X.glance && X.glance.length) { head('Property at a glance'); X.glance.forEach(([k, v]) => put(k, v)); if (X.amenities && X.amenities.length) put('Amenities', X.amenities.join(' · ')); }
    if ((X.location && X.location.length) || X.submarket) { head('Location and market'); if (X.submarket) put('Submarket', X.submarket); (X.location || []).forEach((t) => put('•', t)); }
    if (X.plan) { head('Business plan'); put('', X.plan); }
    if (X.demo) { head('Demographics' + (X.demo.source ? ' (' + X.demo.source + ')' : '')); put('', X.demo.head.slice(1).join('   |   '), { bold2: true }); X.demo.rows.forEach((r) => put(r[0], r.slice(1).join('   |   '))); }
    if (X.terms && X.terms.length) { head('Offering'); X.terms.forEach(([k, v]) => put(k, v)); }
    if (X.contacts && X.contacts.length) { head('Contacts (as listed in the OM)'); X.contacts.forEach((c) => put(c.name, [c.title, c.firm || X.firm, c.phone, c.email, c.license ? 'Lic. ' + c.license : ''].filter(Boolean).join(' · '))); }
    es.eachRow((row) => { const t = String(row.getCell(2).value || ''); if (t.length > 95) row.height = 15 * Math.ceil(t.length / 95) + 3; });
    // Unit mix and rent grid on its own tab, with live totals (unit-weighted averages).
    if (X.grid && X.grid.rows.length) {
      const g = X.grid;
      const um = wb.addWorksheet('Unit mix', { views: [{ showGridLines: false }] });
      um.columns = g.head.map((h, k) => ({ width: k === 0 ? 20 : 13 }));
      g.head.forEach((h, k) => { const c = um.getCell(1, k + 1); c.value = h; c.font = font({ bold: true, color: { argb: '6B7280' } }); if (k) c.alignment = { horizontal: 'right' }; c.border = { bottom: { style: 'thin', color: { argb: 'D9DEE7' } } }; });
      g.rows.forEach((r, i) => r.forEach((v, k) => { const c = um.getCell(i + 2, k + 1); const cv = cellValue(v); c.value = cv.v === '—' ? null : cv.v; if (cv.fmt) c.numFmt = cv.fmt; c.font = font(); if (k) c.alignment = { horizontal: 'right' }; }));
      const last = g.rows.length + 1, tr = last + 1, L = (k) => String.fromCharCode(65 + k);
      const ix = (name) => g.head.indexOf(name);
      um.getCell(tr, 1).value = 'Total / average';
      const iu = ix('Units');
      for (let k = 1; k < g.head.length; k++) {
        const c = um.getCell(tr, k + 1), col = L(k), U = iu >= 0 ? L(iu) : null, h = g.head[k];
        if (h === 'Units') { c.value = { formula: `SUM(${col}2:${col}${last})` }; c.numFmt = '#,##0'; }
        else if (h === '% of units' && U) { c.value = { formula: `IF(${U}${tr}=0,"",SUM(${col}2:${col}${last}))` }; c.numFmt = '0.0%'; }
        else if ((h === 'Size (SF)' || h === 'In-place' || h === 'Market') && U) { c.value = { formula: `IF(SUMIF(${col}2:${col}${last},">0",${U}2:${U}${last})=0,"",SUMPRODUCT(${col}2:${col}${last},${U}2:${U}${last})/SUMIF(${col}2:${col}${last},">0",${U}2:${U}${last}))` }; c.numFmt = h === 'Size (SF)' ? '#,##0' : '$#,##0'; }
        else if (h === '$/SF') { const rent = L(k - 1), sfc = ix('Size (SF)') >= 0 ? L(ix('Size (SF)')) : null; if (sfc) { c.value = { formula: `IF(OR(${rent}${tr}="",${sfc}${tr}=""),"",${rent}${tr}/${sfc}${tr})` }; c.numFmt = '$0.00'; } }
        c.alignment = { horizontal: 'right' };
      }
      for (let k = 1; k <= g.head.length; k++) { const c = um.getCell(tr, k); c.font = font({ bold: true }); c.border = { top: { style: 'thin', color: { argb: 'D9DEE7' } } }; }
    }
    // Open the workbook on the summary tab.
    wb.views = [{ x: 0, y: 0, width: 12000, height: 20000, firstSheet: 0, activeTab: wb.worksheets.findIndex((w) => w.name === 'Executive summary'), visibility: 'visible' }];
  }
  // Model inputs: the same layout on every deal, with named cells (pd_units, pd_noi…), so your own model can link to it once.
  if (MODEL_INPUTS && extras.model) writeModelSheets(wb, extras.model);
  const buf = await wb.xlsx.writeBuffer();
  if (typeof document === 'undefined') return buf; // for tests
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return null;
}

const MODEL_FMT = { usd: '$#,##0;($#,##0)', usd2: '$#,##0.00;($#,##0.00)', pct: '0.00%;(0.00%)', int: '#,##0', text: '@' };
function writeModelSheets(wb, m) {
  const head = (ws, r, labels) => labels.forEach((t, i) => { const c = ws.getCell(r, i + 1); c.value = t; c.font = { bold: true, size: 10, color: { argb: 'FF6B7280' } }; c.border = { bottom: { style: 'thin', color: { argb: 'FFD9DEE8' } } }; c.alignment = { horizontal: i ? 'right' : 'left' }; });
  const ws = wb.addWorksheet('Model inputs', { views: [{ showGridLines: false, state: 'frozen', ySplit: 4 }] });
  ws.columns = [{ width: 18 }, { width: 32 }, { width: 20 }, { width: 24 }];
  ws.getCell('A1').value = 'Model inputs'; ws.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF0B1220' } };
  ws.getCell('A2').value = 'The same rows on every deal. Link your model to column C, or to the names in column D (for example =pd_noi). Blank means not in the documents.';
  ws.getCell('A2').font = { size: 10, color: { argb: 'FF6B7280' } };
  head(ws, 4, ['Section', 'Item', 'Value', 'Name']);
  m.rows.forEach(([sec, label, v, fmt, name], i) => {
    const r = 5 + i;
    ws.getCell(r, 1).value = sec; ws.getCell(r, 1).font = { size: 10, color: { argb: 'FF6B7280' } };
    ws.getCell(r, 2).value = label;
    const c = ws.getCell(r, 3);
    if (v != null && v !== '') { c.value = v; c.numFmt = MODEL_FMT[fmt] || 'General'; }
    c.alignment = { horizontal: fmt === 'text' ? 'left' : 'right' };
    c.font = { color: { argb: 'FF1D4ED8' } };
    ws.getCell(r, 4).value = name; ws.getCell(r, 4).font = { size: 9, color: { argb: 'FF9CA3AF' } };
    try { wb.definedNames.add("'Model inputs'!$C$" + r, name); } catch (e) { /* ignore */ }
    if (i && m.rows[i - 1][0] !== sec) ['A', 'B', 'C', 'D'].forEach((L) => { ws.getCell(L + r).border = { top: { style: 'thin', color: { argb: 'FFD9DEE8' } } }; });
  });
  if (m.plans && m.plans.length) {
    const fp = wb.addWorksheet('Floor plans', { views: [{ showGridLines: false, state: 'frozen', ySplit: 1 }] });
    fp.columns = [{ width: 22 }, { width: 10 }, { width: 11 }, { width: 11 }, { width: 16 }, { width: 16 }];
    head(fp, 1, ['Floor plan', 'Units', 'Occupied', 'Avg SF', 'In-place rent', 'Market rent']);
    m.plans.forEach((row, i) => row.forEach((v, k) => { const c = fp.getCell(2 + i, k + 1); if (v != null) c.value = v; if (k >= 4) c.numFmt = '$#,##0'; else if (k) c.numFmt = '#,##0'; }));
  }
  if (m.t12) {
    const tm = wb.addWorksheet('T12 by month', { views: [{ showGridLines: false, state: 'frozen', xSplit: 1, ySplit: 1 }] });
    tm.columns = [{ width: 28 }, ...m.t12.months.map(() => ({ width: 12 })), { width: 14 }];
    head(tm, 1, ['Line', ...m.t12.months, 'Total']);
    m.t12.rows.forEach((row, i) => row.forEach((v, k) => {
      const c = tm.getCell(2 + i, k + 1); c.value = v;
      if (k) c.numFmt = '$#,##0;($#,##0)';
      if (/^(Effective gross income|Total operating expenses|Net operating income)$/.test(row[0])) c.font = { bold: true };
    }));
  }
}
