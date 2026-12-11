// Data layer. Uses Supabase when configured, otherwise a DEMO store in this browser.
import { CONFIG } from './config.js';
import { DEFAULT_QUESTIONS, DEFAULT_RULES, DEMO_BRANCHES, DEMO_MEMBERS } from './seed.js';

export const DEMO = !CONFIG.SUPABASE_URL || CONFIG.SUPABASE_URL.startsWith('YOUR');

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now());
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const iso = d => d.toISOString().slice(0, 10);

/* ------------------------------ Supabase ------------------------------ */
let sb = null;
async function client() {
  if (!sb) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  }
  return sb;
}
function chk({ data, error }) { if (error) throw new Error(error.message); return data; }

/* ------------------------------ Demo store ------------------------------ */
const KEY = 'ra_demo_v1';
function seedDemo() {
  const branches = DEMO_BRANCHES.map(b => ({ id: uid(), ...b }));
  const byCode = Object.fromEntries(branches.map(b => [b.code, b.id]));
  const members = DEMO_MEMBERS.map(m => {
    const { branch_code, ...rest } = m;
    return { id: uid(), ...rest, branch_id: byCode[branch_code] };
  });
  const admin = { id: 'demo-admin', email: 'admin@demo', full_name: 'Demo Admin (IT & Recovery)', role: 'admin', branch_id: null };
  const managers = branches.map(b => ({ id: 'demo-mgr-' + b.code, email: b.code.toLowerCase() + '@demo', full_name: b.name + ' Branch Manager', role: 'manager', branch_id: b.id }));
  const m2 = members.find(m => m.member_code === 'M0002');
  const sessions = [{
    id: uid(), member_id: m2.id, member_code: m2.member_code, member_name: m2.name, branch_id: m2.branch_id,
    manager_id: managers[0].id, manager_name: managers[0].full_name, overdue_amount: 40000, overdue_days: 100,
    contacted: 'yes', reason: 'व्यापारमा घाटा भयो', category: 'business_loss',
    promise_date_text: 'दुई हप्तामा', promise_date: iso(daysAgo(12)), promise_amount: 5000,
    next_action: 'घरमा गएर भेट्ने', remarks: '', qa: [], extra: {}, created_at: daysAgo(26).toISOString(),
  }];
  return {
    branches, members, sessions,
    profiles: [admin, ...managers],
    questions: DEFAULT_QUESTIONS.map(q => ({ id: uid(), ...q })),
    rules: DEFAULT_RULES.map(r => ({ id: uid(), active: true, keywords: null, value: null, category: null, ...r })),
    settings: { followup_days: '7' },
  };
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.branches) return s; } catch (e) { /* reset */ }
  const s = seedDemo(); save(s); return s;
}
function save(s) { localStorage.setItem(KEY, JSON.stringify(s)); }
function upsertLocal(table, row) {
  const s = load();
  if (row.id) { const i = s[table].findIndex(x => x.id === row.id); if (i >= 0) s[table][i] = { ...s[table][i], ...row }; else s[table].push(row); }
  else s[table].push({ ...row, id: uid() });
  save(s);
}
function removeLocal(table, id) { const s = load(); s[table] = s[table].filter(x => x.id !== id); save(s); }
export function resetDemo() { localStorage.removeItem(KEY); localStorage.removeItem('ra_demo_user'); }

/* ------------------------------ Auth ------------------------------ */
export async function currentUser() {
  if (DEMO) {
    const id = localStorage.getItem('ra_demo_user');
    return id ? load().profiles.find(p => p.id === id) || null : null;
  }
  const c = await client();
  const { data: { session } } = await c.auth.getSession();
  if (!session) return null;
  const p = chk(await c.from('profiles').select('*').eq('id', session.user.id).maybeSingle());
  return p || { id: session.user.id, email: session.user.email, role: 'pending' };
}
export async function demoLogin(profileId) { localStorage.setItem('ra_demo_user', profileId); }
export async function signIn(email, password) {
  const c = await client();
  chk(await c.auth.signInWithPassword({ email, password }));
}
export async function signUp(email, password, full_name) {
  const c = await client();
  return chk(await c.auth.signUp({ email, password, options: { data: { full_name } } }));
}
export async function signOut() {
  if (DEMO) { localStorage.removeItem('ra_demo_user'); return; }
  const c = await client(); await c.auth.signOut();
}

/* ------------------------------ Generic tables ------------------------------ */
async function list(table, order) {
  if (DEMO) {
    const rows = [...load()[table]];
    if (order) rows.sort((a, b) => (a[order] > b[order] ? 1 : a[order] < b[order] ? -1 : 0));
    return rows;
  }
  const c = await client();
  let q = c.from(table).select('*');
  if (order) q = q.order(order);
  return chk(await q);
}
async function upsert(table, row) {
  if (DEMO) return upsertLocal(table, row);
  const c = await client();
  const clean = { ...row };
  if (!clean.id) delete clean.id;
  chk(await c.from(table).upsert(clean));
}
async function remove(table, id) {
  if (DEMO) return removeLocal(table, id);
  const c = await client();
  chk(await c.from(table).delete().eq('id', id));
}

export const listBranches = () => list('branches', 'code');
export const saveBranch = b => upsert('branches', { id: b.id, code: b.code, name: b.name });
export const deleteBranch = id => remove('branches', id);

export const listQuestions = () => list('questions', 'sort_order');
export const saveQuestion = q => upsert('questions', q);
export const deleteQuestion = id => remove('questions', id);

export const listRules = () => list('rules', 'priority');
export const saveRule = r => upsert('rules', r);
export const deleteRule = id => remove('rules', id);

export const listProfiles = () => list('profiles', 'full_name');
export async function saveProfile(p) {
  if (DEMO) return upsertLocal('profiles', { id: p.id || ('demo-' + uid()), full_name: p.full_name, email: p.email, role: p.role, branch_id: p.branch_id || null });
  const c = await client();
  chk(await c.from('profiles').update({ full_name: p.full_name, role: p.role, branch_id: p.branch_id || null }).eq('id', p.id));
}

export async function getSettings() {
  if (DEMO) return load().settings;
  const c = await client();
  const rows = chk(await c.from('settings').select('*'));
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}
export async function saveSetting(key, value) {
  if (DEMO) { const s = load(); s.settings[key] = String(value); save(s); return; }
  const c = await client();
  chk(await c.from('settings').upsert({ key, value: String(value) }));
}

/* ------------------------------ Members ------------------------------ */
export async function listMembers(branch_id = null) {
  if (DEMO) {
    const rows = load().members;
    return (branch_id ? rows.filter(m => m.branch_id === branch_id) : rows).sort((a, b) => b.overdue_days - a.overdue_days);
  }
  const c = await client();
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = c.from('members').select('*').order('overdue_days', { ascending: false }).range(from, from + 999);
    if (branch_id) q = q.eq('branch_id', branch_id);
    const rows = chk(await q);
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

// rows: [{member_code,name,branch_code,branch_name,phone,center,loan_amount,overdue_amount,overdue_days}]
// mode: 'replace' = remove old members of the branches in this file first, 'upsert' = add/update
export async function importMembers(rows, mode = 'replace') {
  let branches = await listBranches();
  const codes = [...new Set(rows.map(r => r.branch_code))];
  for (const code of codes) {
    if (!branches.find(b => b.code === code)) {
      const name = rows.find(r => r.branch_code === code).branch_name || code;
      await saveBranch({ code, name });
    }
  }
  branches = await listBranches();
  const byCode = Object.fromEntries(branches.map(b => [b.code, b.id]));
  const ids = codes.map(c => byCode[c]);
  const clean = rows.map(r => ({
    member_code: String(r.member_code), name: r.name, branch_id: byCode[r.branch_code],
    phone: r.phone || null, center: r.center || null,
    loan_amount: Number(r.loan_amount) || 0, overdue_amount: Number(r.overdue_amount) || 0, overdue_days: parseInt(r.overdue_days) || 0,
  }));
  if (DEMO) {
    const s = load();
    if (mode === 'replace') s.members = s.members.filter(m => !ids.includes(m.branch_id));
    for (const r of clean) {
      const i = s.members.findIndex(m => m.member_code === r.member_code);
      if (i >= 0) s.members[i] = { ...s.members[i], ...r }; else s.members.push({ id: uid(), ...r });
    }
    save(s);
    return clean.length;
  }
  const c = await client();
  if (mode === 'replace') chk(await c.from('members').delete().in('branch_id', ids));
  for (let i = 0; i < clean.length; i += 500) {
    chk(await c.from('members').upsert(clean.slice(i, i + 500), { onConflict: 'member_code' }));
  }
  return clean.length;
}

export async function deleteMembers(branch_id = null) {
  if (DEMO) { const s = load(); s.members = branch_id ? s.members.filter(m => m.branch_id !== branch_id) : []; save(s); return; }
  const c = await client();
  let q = c.from('members').delete();
  q = branch_id ? q.eq('branch_id', branch_id) : q.not('id', 'is', null);
  chk(await q);
}

/* ------------------------------ Sessions (interviews) ------------------------------ */
export async function listSessions({ branch_id = null, from = null, to = null } = {}) {
  if (DEMO) {
    return load().sessions
      .filter(s => (!branch_id || s.branch_id === branch_id) && (!from || s.created_at.slice(0, 10) >= from) && (!to || s.created_at.slice(0, 10) <= to))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }
  const c = await client();
  const out = [];
  for (let start = 0; ; start += 1000) {
    let q = c.from('sessions').select('*').order('created_at', { ascending: false }).range(start, start + 999);
    if (branch_id) q = q.eq('branch_id', branch_id);
    if (from) q = q.gte('created_at', from);
    if (to) q = q.lte('created_at', to + 'T23:59:59');
    const rows = chk(await q);
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export async function lastSessionFor(member_code) {
  if (DEMO) {
    return load().sessions.filter(s => s.member_code === member_code).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] || null;
  }
  const c = await client();
  const rows = chk(await c.from('sessions').select('*').eq('member_code', member_code).order('created_at', { ascending: false }).limit(1));
  return rows[0] || null;
}

export async function insertSession(s) {
  if (DEMO) { const st = load(); st.sessions.push({ id: uid(), created_at: new Date().toISOString(), ...s }); save(st); return; }
  const c = await client();
  chk(await c.from('sessions').insert(s));
}
export const deleteSession = id => remove('sessions', id);
