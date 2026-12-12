export const ok = (n) => typeof n === 'number' && isFinite(n);
// Negatives in accounting style: ($149,040) and (6.2%).
export const usd = (n, d = 0) => { if (!ok(n)) return '—'; const s = '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); return n < 0 && Math.abs(n) >= 0.5 * Math.pow(10, -d) ? '(' + s + ')' : s; };
export const pct = (n, d = 1) => { if (!ok(n)) return '—'; const s = Math.abs(n).toFixed(d) + '%'; return n < 0 && Number(Math.abs(n).toFixed(d)) !== 0 ? '(' + s + ')' : s; };
export const int = (n) => ok(n) ? Math.round(n).toLocaleString('en-US') : '—';
export const signed = (n, d = 1) => ok(n) ? (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d) : '—';
export const kfmt = (n) => ok(n) ? (n < 0 ? '-' : '') + '$' + Math.round(Math.abs(n) / 1000).toLocaleString('en-US') + 'K' : '—';
export const num = (s) => { const n = parseFloat(String(s == null ? '' : s).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
export const withCommas = (raw) => {
  const str = String(raw == null ? '' : raw);
  const clean = str.replace(/[^0-9.]/g, '');
  if (!clean) return '';
  const dot = clean.indexOf('.');
  const intPart = (dot === -1 ? clean : clean.slice(0, dot)).replace(/^0+(?=\d)/, '');
  const decPart = dot === -1 ? null : clean.slice(dot + 1).replace(/\./g, '');
  return (intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') || '0') + (decPart === null ? '' : '.' + decPart);
};
export const today = () => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const csvOf = (rows) => rows.map((r) => r.map((x) => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"').join(',')).join('\r\n');
export const downloadCsv = (rows, name) => {
  const url = URL.createObjectURL(new Blob(['﻿' + csvOf(rows)], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
export const slug = (s) => String(s || 'perdoor').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'perdoor';
