// "Ask": a conversation about one saved report, answered from the report's figures and the original
// files kept in this browser. Conversations are saved per report in this browser.
import { findRecent } from './recent.js';
import { getFiles, putPrep } from './fileStore.js';
import { openLink } from './shareLink.js';
import { prepareFile, pdfToText, XrayError } from './client.js';
import { authHeader } from '../lib/account.js';
import { readAttachments, fetchAttachment } from './attach.js';

const CHATS = 'perdoor.chats';
const MAX_CHATS = 40, MAX_TURNS = 40;
const BUDGET = 4_000_000; // characters sent per question (the upload limit is 4.5 MB)
const NAMES = { om: 'OM', rent_roll: 'Rent roll', t12: 'T12', location: 'Location' };

const readAll = () => { try { return JSON.parse(localStorage.getItem(CHATS) || '{}') || {}; } catch (e) { return {}; } };
export const loadChat = (id) => (readAll()[id] || {}).t || [];
export function saveChat(id, turns) {
  const all = readAll();
  if (turns.length) all[id] = { at: Date.now(), t: turns.slice(-MAX_TURNS) }; else delete all[id];
  const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
  keys.slice(MAX_CHATS).forEach((k) => delete all[k]);
  try { localStorage.setItem(CHATS, JSON.stringify(all)); } catch (e) { /* full: keep going without saving */ }
}

const typeOf = (title) => {
  const t = String(title || '').toLowerCase();
  return t.startsWith('om') ? 'om' : t.startsWith('rent') ? 'rent_roll' : t.startsWith('t12') ? 't12' : t.startsWith('loc') ? 'location' : t.startsWith('comb') ? 'combined' : '';
};

// What a question is asked about, for one saved report: { kind, name, files: [names], report, docs }.
const ctxCache = new Map();
export function chatContext(id) {
  if (ctxCache.has(id)) return ctxCache.get(id);
  const job = (async () => {
    const e = findRecent(id);
    if (!e) throw new XrayError('This report is no longer saved in this browser.');
    const combined = Array.isArray(e.parts);
    const parts = combined ? e.parts : [e];
    const opened = await Promise.all(parts.map((p) => openLink(p.url).then((o) => ({ p, o })).catch(() => null)));
    const report = opened.filter(Boolean).map(({ p, o }) => '## ' + (NAMES[o.t] || p.title || 'X-Ray') + ' X-Ray' + (p.name ? ' · ' + p.name : '') + '\n' + JSON.stringify(o.d)).join('\n\n').slice(0, 56000)
      + (combined && e.summary && e.summary.text ? '\n\n## Executive summary (written by AI from the reports)\n' + e.summary.text : '');
    const kept = await getFiles(parts.map((p) => p.fk || (p.src && (findRecent(p.src) || {}).fk)));
    const docs = await prepDocs(kept, report.length);
    const types = opened.filter(Boolean).map(({ o }) => o.t);
    return { types, kind: combined ? 'combined' : typeOf(e.title), name: e.name, title: e.title, files: docs.map((d) => d.name), missing: kept.length < parts.filter((p) => typeOf(p.title) !== 'location').length, report, docs };
  })();
  ctxCache.set(id, job);
  job.catch(() => ctxCache.delete(id));
  return job;
}

// Prepare each file the same way an X-Ray does; if they don't fit together, later PDFs go as text.
async function prepDocs(kept, used0) {
    const docs = []; let used = used0;
    for (const f of kept) {
      const file = new File([f.blob], f.name, { type: f.type });
      let d = f.prep || null;
      if (!d) { try { d = await prepareFile(file); if (d && f.fk) putPrep(f.fk, d); } catch (err) { d = null; } }
      if (d && d.kind === 'pdf' && used + d.data.length + (d.text || '').length > BUDGET) {
        try { const t = await pdfToText(await f.blob.arrayBuffer()); d = { name: f.name, kind: 'text', text: t.text }; } catch (err) { d = null; }
      }
      if (d && d.kind === 'text') d = { ...d, text: String(d.text || '').slice(0, Math.max(0, Math.min(350000, BUDGET - used))) };
      if (!d || (d.kind === 'text' && d.text.length < 20)) continue;
      used += d.kind === 'pdf' ? d.data.length + (d.text || '').length : d.text.length;
      docs.push({ name: d.name || f.name, kind: d.kind, data: d.data, text: d.text });
    }
    return docs;
}

// For someone who opened a shared link that allows questions: the report carried in the link, and the
// original files if the sender attached them.
export function sharedContext(key, obj, att) {
  if (ctxCache.has(key)) return ctxCache.get(key);
  const job = (async () => {
    const combined = obj.t === 'combined';
    const parts = combined ? obj.p : [obj];
    const report = parts.map((p) => '## ' + (NAMES[p.t] || 'X-Ray') + ' X-Ray\n' + JSON.stringify(p.d)).join('\n\n').slice(0, 56000)
      + (combined && obj.s && obj.s.text ? '\n\n## Executive summary (written by AI from the reports)\n' + obj.s.text : '');
    let kept = [];
    if (att) {
      const list = await readAttachments(att).catch(() => null);
      for (const f of (list && list.files) || []) {
        try { kept.push({ name: f.n, type: f.t, size: f.s, blob: await fetchAttachment(att, f) }); } catch (e) { /* gone */ }
      }
    }
    const docs = await prepDocs(kept, report.length);
    return { types: parts.map((p) => p.t), kind: combined ? 'combined' : parts[0].t, files: docs.map((d) => d.name), missing: false, shared: !att, report, docs };
  })();
  ctxCache.set(key, job);
  job.catch(() => ctxCache.delete(key));
  return job;
}

export async function askChat(ctx, history, question) {
  let res;
  try {
    res = await fetch('/api/xray', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify({ mode: 'chat', docs: ctx.docs, report: ctx.report, history: history.filter((h) => h.a && !h.err).slice(-6).map((h) => ({ q: h.q, a: h.a })), question }),
    });
  } catch (e) { throw new XrayError('We couldn’t reach perdoor. Check your connection and try again.'); }
  let body = null;
  try { body = await res.json(); } catch (e) { /* not JSON */ }
  if (!res.ok || !body || body.error) {
    if (res.status === 413) throw new XrayError('These documents are too large to ask about together.');
    throw new XrayError((body && body.error) || 'We couldn’t answer that. Please try again.');
  }
  return body.answer || '';
}

export const IDEAS = {
  om: ['How does the pro forma NOI compare with the actual T12?', 'Is there a renovation plan, and what rent premiums are assumed?', 'What does the OM say about the loan or financing?'],
  rent_roll: ['What is the average rent on the 2-bed units?', 'Which units have the largest balances owed?', 'How many leases expire in the next 90 days?'],
  t12: ['Which expense lines grew the most over the year?', 'Are there any one-time items in repairs?', 'What is the trend in other income?'],
  location: ['How does the median rent compare with incomes nearby?', 'What are the biggest employers within the drive time?', 'How fast has the population grown?'],
  combined: ['Do the OM’s rents match the rent roll?', 'How does the OM’s NOI compare with the T12?', 'What are the biggest risks across these documents?'],
};

// Suggested questions that fit the documents actually in this report.
export function ideasFor(ctx) {
  if (!ctx) return [];
  if (ctx.kind !== 'combined') return IDEAS[ctx.kind] || IDEAS.om;
  const has = (t) => ctx.types.includes(t);
  const out = [];
  if (has('om') && has('rent_roll')) out.push('Do the OM’s rents match the rent roll?');
  if (has('om') && has('t12')) out.push('How does the OM’s NOI compare with the T12?');
  if (has('rent_roll') && has('t12')) out.push('Does the rent roll support the rental income in the T12?');
  if (has('location') && (has('rent_roll') || has('om'))) out.push('How do the rents compare with incomes in the area?');
  out.push('What are the biggest risks across these documents?');
  return out.slice(0, 3);
}
