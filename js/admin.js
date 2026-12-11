import * as db from './db.js';
import { CATEGORIES, TRIGGERS, QTYPES } from './seed.js';
import { $, $$, esc, fmtMoney, toast, daysAgoISO, todayISO, options, formDialog, infoDialog, fmtDateTime } from './ui.js';

let user, branches = [], settings = {};
const catLabel = c => (CATEGORIES.find(x => x[0] === c) || [c, c || '—'])[1];
const bName = id => { const b = branches.find(x => x.id === id); return b ? `${b.code} – ${b.name}` : '—'; };
const branchOpts = (blank = 'All branches') => [['', blank], ...branches.map(b => [b.id, `${b.code} – ${b.name}`])];

(async () => {
  user = await db.currentUser();
  if (!user || user.role !== 'admin') { location.href = 'index.html'; return; }
  $('#who').textContent = user.full_name || user.email;
  $('#logout').onclick = async () => { await db.signOut(); location.href = 'index.html'; };
  if (db.DEMO) {
    $('#demoBanner').classList.remove('hidden');
    const r = $('#resetDemo'); r.classList.remove('hidden');
    r.onclick = () => { if (confirm('Reset all demo data?')) { db.resetDemo(); location.href = 'index.html'; } };
  }
  window.addEventListener('hashchange', route);
  await route();
})().catch(err => toast(err.message, 'err'));

async function route() {
  const tab = (location.hash || '#dashboard').slice(1);
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + tab));
  branches = await db.listBranches();
  settings = await db.getSettings();
  const view = $('#view');
  view.innerHTML = '<div class="card">Loading…</div>';
  try {
    await ({ dashboard, responses, members, questions, rules, branches: branchesTab, users, settings: settingsTab }[tab] || dashboard)(view);
  } catch (err) { view.innerHTML = `<div class="card">Error: ${esc(err.message)}</div>`; }
}

/* ------------------------------ Dashboard ------------------------------ */
async function dashboard(view) {
  const days = parseInt(settings.followup_days) || 7;
  const [mem, ses] = await Promise.all([db.listMembers(), db.listSessions({ from: daysAgoISO(days) })]);
  const done = new Set(ses.map(s => s.member_code));
  const totalOverdue = mem.reduce((a, m) => a + Number(m.overdue_amount || 0), 0);
  const promised = ses.reduce((a, s) => a + Number(s.promise_amount || 0), 0);
  const rows = branches.map(b => {
    const bm = mem.filter(m => m.branch_id === b.id);
    const bs = ses.filter(s => s.branch_id === b.id);
    const asked = bm.filter(m => done.has(m.member_code)).length;
    return { b, count: bm.length, overdue: bm.reduce((a, m) => a + Number(m.overdue_amount || 0), 0), asked,
      pct: bm.length ? Math.round(asked * 100 / bm.length) : 0, promised: bs.reduce((a, s) => a + Number(s.promise_amount || 0), 0),
      notContacted: bs.filter(s => s.contacted === 'no').length };
  });
  const cats = {};
  ses.forEach(s => { cats[s.category || 'other'] = (cats[s.category || 'other'] || 0) + 1; });
  view.innerHTML = `
    <div class="stats">
      <div class="stat"><span>Overdue members</span><b>${mem.length}</b></div>
      <div class="stat"><span>Followed up (last ${days} days)</span><b>${done.size}</b></div>
      <div class="stat"><span>Pending</span><b>${mem.filter(m => !done.has(m.member_code)).length}</b></div>
      <div class="stat"><span>Total overdue</span><b>${fmtMoney(totalOverdue)}</b></div>
      <div class="stat"><span>Promised (last ${days} days)</span><b>${fmtMoney(promised)}</b></div>
    </div>
    <div class="card"><h2>Branch-wise follow-up</h2><div style="overflow-x:auto"><table>
      <thead><tr><th>Branch</th><th class="num">Members</th><th class="num">Overdue</th><th class="num">Followed up</th><th class="num">%</th><th class="num">Not contacted</th><th class="num">Promised</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td>${esc(r.b.code)} – ${esc(r.b.name)}</td><td class="num">${r.count}</td><td class="num">${fmtMoney(r.overdue)}</td>
        <td class="num">${r.asked}</td><td class="num"><span class="pill ${r.pct < 50 ? 'danger' : r.pct < 90 ? 'warn' : ''}">${r.pct}%</span></td>
        <td class="num">${r.notContacted}</td><td class="num">${fmtMoney(r.promised)}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No branches yet.</td></tr>'}</tbody></table></div></div>
    <div class="card"><h2>Reasons for non-payment (last ${days} days)</h2><table><tbody>
      ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<tr><td>${esc(catLabel(c))}</td><td class="num">${n}</td></tr>`).join('') || '<tr><td class="muted">No responses yet.</td></tr>'}
    </tbody></table></div>`;
}

/* ------------------------------ Responses ------------------------------ */
async function responses(view) {
  view.innerHTML = `<div class="card"><div class="row">
      <select id="fBranch" style="max-width:240px">${options(branchOpts())}</select>
      <label class="row">From <input type="date" id="fFrom" value="${daysAgoISO(30)}" style="width:auto"></label>
      <label class="row">To <input type="date" id="fTo" value="${todayISO()}" style="width:auto"></label>
      <select id="fCat" style="max-width:220px">${options([['', 'All reasons'], ...CATEGORIES])}</select>
      <span class="grow"></span>
      <button class="btn primary" id="xls">⬇ Excel</button>
    </div></div><div class="card"><div style="overflow-x:auto"><table id="rt"></table></div></div>`;
  let rows = [];
  const load = async () => {
    rows = await db.listSessions({ branch_id: $('#fBranch').value || null, from: $('#fFrom').value, to: $('#fTo').value });
    const cat = $('#fCat').value;
    if (cat) rows = rows.filter(s => (s.category || 'other') === cat);
    $('#rt').innerHTML = `<thead><tr><th>Date</th><th>Branch</th><th>Member</th><th>Manager</th><th>Contacted</th><th>Reason</th><th>Promise</th><th class="num">Amount</th><th>Next action</th></tr></thead><tbody>
      ${rows.map(s => `<tr class="click" data-id="${esc(s.id)}"><td>${esc(fmtDateTime(s.created_at))}</td><td>${esc(bName(s.branch_id))}</td>
        <td>${esc(s.member_name)}<br><small class="muted">${esc(s.member_code)}</small></td><td>${esc(s.manager_name || '')}</td>
        <td>${s.contacted === 'yes' ? '<span class="pill">Yes</span>' : s.contacted === 'no' ? '<span class="pill danger">No</span>' : '—'}</td>
        <td><span class="pill grey">${esc(catLabel(s.category))}</span><br>${esc(s.reason || '')}</td>
        <td>${esc(s.promise_date || '')}<br><small class="muted">${esc(s.promise_date_text || '')}</small></td>
        <td class="num">${fmtMoney(s.promise_amount)}</td><td>${esc(s.next_action || '')}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">No responses for this filter.</td></tr>'}</tbody>`;
    $$('#rt tr.click').forEach(tr => tr.onclick = () => showSession(rows.find(s => s.id === tr.dataset.id)));
  };
  ['#fBranch', '#fFrom', '#fTo', '#fCat'].forEach(s => $(s).onchange = load);
  $('#xls').onclick = () => {
    const data = rows.map(s => ({
      Date: fmtDateTime(s.created_at), Branch: bName(s.branch_id), 'Member code': s.member_code, 'Member name': s.member_name,
      Manager: s.manager_name, 'Overdue amount': s.overdue_amount, 'Overdue days': s.overdue_days,
      Contacted: s.contacted, 'Reason category': catLabel(s.category), Reason: s.reason,
      'Promise date': s.promise_date, 'Promise (as said)': s.promise_date_text, 'Promise amount': s.promise_amount,
      'Next action': s.next_action, Remarks: s.remarks, 'Cross-question notes': s.extra?.followup_notes || '',
      'Full conversation': (s.qa || []).map(x => `${x.followup ? '  ↳ ' : ''}Q: ${x.q}\nA: ${x.a || '—'}`).join('\n'),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Responses');
    XLSX.writeFile(wb, `recovery_responses_${todayISO()}.xlsx`);
  };
  await load();
}

function showSession(s) {
  infoDialog(`${s.member_name} (${s.member_code})`, `
    <p class="muted">${esc(fmtDateTime(s.created_at))} · ${esc(bName(s.branch_id))} · ${esc(s.manager_name || '')}</p>
    <table><tbody>
      <tr><th>Overdue</th><td>${fmtMoney(s.overdue_amount)} · ${esc(s.overdue_days)} days</td></tr>
      <tr><th>Contacted</th><td>${esc(s.contacted || '—')}</td></tr>
      <tr><th>Reason</th><td>${esc(catLabel(s.category))} — ${esc(s.reason || '')}</td></tr>
      <tr><th>Promise</th><td>${esc(s.promise_date || '')} ${esc(s.promise_date_text ? '(' + s.promise_date_text + ')' : '')} · ${fmtMoney(s.promise_amount)}</td></tr>
      <tr><th>Next action</th><td>${esc(s.next_action || '')}</td></tr>
      <tr><th>Remarks</th><td>${esc(s.remarks || '')}</td></tr>
    </tbody></table>
    <h4>Conversation</h4>
    ${(s.qa || []).map(x => `<div class="qa-item"><div class="q ${x.followup ? 'fu' : ''}">${esc(x.q)}</div><div>${esc(x.a || '—')}</div></div>`).join('') || '<p class="muted">—</p>'}
    ${db.DEMO || user.role === 'admin' ? `<div class="row end"><button class="btn danger sm" id="delSes">Delete this response</button></div>` : ''}`);
  const d = $('#delSes');
  if (d) d.onclick = async () => { if (!confirm('Delete this response?')) return; await db.deleteSession(s.id); $('dialog')?.close(); $('dialog')?.remove(); route(); };
}

/* ------------------------------ Members ------------------------------ */
const ALIASES = {
  member_code: ['member code', 'member id', 'memberid', 'member no', 'member number', 'code', 'client id', 'client code', 'account no', 'account number', 'सदस्य नं', 'सदस्य कोड'],
  name: ['name', 'member name', 'client name', 'full name', 'नाम', 'सदस्यको नाम'],
  branch_code: ['branch code', 'branch', 'branch id', 'शाखा', 'शाखा कोड'],
  branch_name: ['branch name', 'शाखाको नाम'],
  phone: ['phone', 'mobile', 'contact', 'phone no', 'mobile no', 'फोन', 'मोबाइल'],
  center: ['center', 'centre', 'center name', 'group', 'केन्द्र', 'समूह'],
  loan_amount: ['loan amount', 'loan', 'disbursed amount', 'principal', 'कर्जा रकम'],
  overdue_amount: ['overdue amount', 'overdue', 'dues', 'due amount', 'arrear', 'बक्यौता', 'भाका नाघेको रकम'],
  overdue_days: ['overdue days', 'days', 'dpd', 'days past due', 'od days', 'नाघेको दिन'],
};
const normH = h => String(h).toLowerCase().replace(/[_\-.]/g, ' ').replace(/\s+/g, ' ').trim();

function mapRows(raw, defaultBranch) {
  if (!raw.length) return { rows: [], found: {}, missing: ['data'] };
  const headers = Object.keys(raw[0]);
  const found = {};
  for (const [key, al] of Object.entries(ALIASES)) {
    const h = headers.find(x => normH(x) === key.replace(/_/g, ' ') || al.includes(normH(x)));
    if (h) found[key] = h;
  }
  const missing = ['member_code', 'name', 'overdue_amount'].filter(k => !found[k]);
  if (!found.branch_code && !defaultBranch) missing.push('branch_code (or choose a branch)');
  const rows = raw.map(r => {
    const o = {};
    for (const k of Object.keys(ALIASES)) o[k] = found[k] ? String(r[found[k]] ?? '').trim() : '';
    if (!o.branch_code && defaultBranch) o.branch_code = defaultBranch;
    for (const k of ['loan_amount', 'overdue_amount', 'overdue_days']) o[k] = Number(String(o[k]).replace(/,/g, '')) || 0;
    return o;
  }).filter(r => r.member_code && r.name);
  return { rows, found, missing };
}

async function members(view) {
  view.innerHTML = `
    <div class="card"><h2>Upload overdue members (from CBS)</h2>
      <p class="muted">Excel (.xlsx) or CSV. Columns: <b>member_code, name, branch_code, overdue_amount, overdue_days</b> (optional: branch_name, phone, center, loan_amount). Common header names are detected automatically.</p>
      <div class="row">
        <input type="file" id="file" accept=".xlsx,.xls,.csv" style="max-width:320px">
        <select id="defBranch" style="max-width:240px">${options([['', 'Branch from file'], ...branches.map(b => [b.code, 'All rows → ' + b.code + ' – ' + b.name])])}</select>
        <select id="mode" style="max-width:300px">${options([['replace', 'Replace old list of these branches (monthly refresh)'], ['upsert', 'Add / update only']])}</select>
        <button class="btn" id="tpl">⬇ Template</button>
      </div>
      <div id="preview" style="margin-top:12px"></div>
    </div>
    <div class="card"><div class="row" style="margin-bottom:10px"><h2 class="grow" style="margin:0">Members</h2>
      <select id="mBranch" style="max-width:240px">${options(branchOpts())}</select>
      <button class="btn danger sm" id="delAll">Delete shown</button></div>
      <div style="overflow-x:auto"><table id="mt"></table></div></div>`;

  let parsed = null;
  const readFile = async () => {
    const f = $('#file').files[0];
    if (!f) return;
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    parsed = mapRows(raw, $('#defBranch').value);
    const p = $('#preview');
    if (parsed.missing.length) { p.innerHTML = `<div class="banner">Missing columns: <b>${esc(parsed.missing.join(', '))}</b>. Rename the headers or use the template.</div>`; return; }
    p.innerHTML = `<p>Found <b>${parsed.rows.length}</b> members in <b>${new Set(parsed.rows.map(r => r.branch_code)).size}</b> branch(es). Columns: ${Object.entries(parsed.found).map(([k, v]) => `<span class="pill grey">${esc(k)} ← ${esc(v)}</span>`).join(' ')}</p>
      <button class="btn primary" id="doImport">Import ${parsed.rows.length} members</button>`;
    $('#doImport').onclick = async () => {
      try { const n = await db.importMembers(parsed.rows, $('#mode').value); toast(`Imported ${n} members`, 'ok'); route(); }
      catch (err) { toast(err.message, 'err'); }
    };
  };
  $('#file').onchange = readFile;
  $('#defBranch').onchange = readFile;
  $('#tpl').onclick = () => {
    const ws = XLSX.utils.json_to_sheet([
      { member_code: 'M0001', name: 'सीता श्रेष्ठ', branch_code: 'KTM', branch_name: 'Kathmandu', phone: '98XXXXXXXX', center: 'Kalimati Center', loan_amount: 100000, overdue_amount: 12500, overdue_days: 35 },
    ]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Members');
    XLSX.writeFile(wb, 'overdue_members_template.xlsx');
  };
  const loadList = async () => {
    const rows = await db.listMembers($('#mBranch').value || null);
    $('#mt').innerHTML = `<thead><tr><th>Code</th><th>Name</th><th>Branch</th><th>Center</th><th>Phone</th><th class="num">Loan</th><th class="num">Overdue</th><th class="num">Days</th></tr></thead><tbody>
      ${rows.slice(0, 1000).map(m => `<tr><td>${esc(m.member_code)}</td><td>${esc(m.name)}</td><td>${esc(bName(m.branch_id))}</td><td>${esc(m.center || '')}</td><td>${esc(m.phone || '')}</td>
      <td class="num">${fmtMoney(m.loan_amount)}</td><td class="num">${fmtMoney(m.overdue_amount)}</td><td class="num">${esc(m.overdue_days)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">No members. Upload a file above.</td></tr>'}
      ${rows.length > 1000 ? `<tr><td colspan="8" class="muted">Showing first 1000 of ${rows.length}</td></tr>` : ''}</tbody>`;
  };
  $('#mBranch').onchange = loadList;
  $('#delAll').onclick = async () => {
    const b = $('#mBranch').value;
    if (!confirm(b ? `Delete all members of ${bName(b)}?` : 'Delete ALL members of ALL branches?')) return;
    await db.deleteMembers(b || null); toast('Deleted', 'ok'); loadList();
  };
  await loadList();
}

/* ------------------------------ Generic CRUD table ------------------------------ */
async function crud(view, { title, intro = '', load, save, del, columns, fields, defaults = {}, canAdd = true }) {
  const rows = await load();
  view.innerHTML = `<div class="card"><div class="row" style="margin-bottom:10px"><h2 class="grow" style="margin:0">${esc(title)}</h2>
    ${canAdd ? '<button class="btn primary" id="add">+ Add</button>' : ''}</div>
    ${intro ? `<p class="muted">${intro}</p>` : ''}
    <div style="overflow-x:auto"><table><thead><tr>${columns.map(c => `<th>${esc(c.label)}</th>`).join('')}<th></th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr>${columns.map(c => `<td>${c.render ? c.render(r) : esc(r[c.key])}</td>`).join('')}
      <td style="white-space:nowrap"><button class="btn sm" data-edit="${i}">Edit</button>${del ? ` <button class="btn sm danger" data-del="${i}">Delete</button>` : ''}</td></tr>`).join('')
      || `<tr><td colspan="${columns.length + 1}" class="muted">Nothing yet.</td></tr>`}</tbody></table></div></div>`;
  const edit = async r => {
    const v = await formDialog(r ? 'Edit' : 'Add', fields, r || defaults);
    if (!v) return;
    try { await save(v); toast('Saved', 'ok'); route(); } catch (err) { toast(err.message, 'err'); }
  };
  if (canAdd) $('#add').onclick = () => edit(null);
  $$('[data-edit]', view).forEach(b => b.onclick = () => edit(rows[b.dataset.edit]));
  $$('[data-del]', view).forEach(b => b.onclick = async () => {
    if (!confirm('Delete this?')) return;
    try { await del(rows[b.dataset.del].id); toast('Deleted', 'ok'); route(); } catch (err) { toast(err.message, 'err'); }
  });
}

const PLACEHOLDERS = '{name} {code} {overdue} {days} {loan} {center} {promise_amount} {remaining} {last_promise_date} {last_promise_amount}';

async function questions(view) {
  await crud(view, {
    title: 'Main questions (asked in this order)',
    intro: `AI reads these aloud for every member. You can use: <code>${esc(PLACEHOLDERS)}</code>. Keep the field names <b>contacted, reason, promise_date, promise_amount, next_action, remarks</b> for the built-in summary; any new field name is saved as extra data.`,
    load: db.listQuestions, save: db.saveQuestion, del: db.deleteQuestion,
    defaults: { sort_order: 10, qtype: 'text', required: true, active: true },
    columns: [
      { key: 'sort_order', label: '#' },
      { key: 'text_ne', label: 'Question' },
      { key: 'field', label: 'Field' },
      { label: 'Type', render: r => esc((QTYPES.find(t => t[0] === r.qtype) || [, r.qtype])[1]) },
      { label: 'Active', render: r => r.active !== false ? '<span class="pill">On</span>' : '<span class="pill grey">Off</span>' },
    ],
    fields: [
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'text_ne', label: 'Question text (Nepali)', type: 'textarea', required: true },
      { key: 'field', label: 'Field name (english, no spaces)', required: true },
      { key: 'qtype', label: 'Answer type', type: 'select', options: QTYPES, help: 'Yes/No, Date and Amount answers are checked; unclear answers are asked again.' },
      { key: 'required', label: 'Required', type: 'checkbox', checkLabel: 'Ask again if answer is too short/unclear' },
      { key: 'active', label: 'Active', type: 'checkbox', checkLabel: 'Ask this question' },
    ],
  });
}

async function rules(view) {
  const qs = await db.listQuestions();
  const fieldOpts = () => [...qs.map(q => [q.field, `${q.field} — ${q.text_ne.slice(0, 40)}…`]), ['any', 'any — after every answer']];
  await crud(view, {
    title: 'Cross-question rules',
    intro: `After a main answer, these rules decide the follow-up (cross) questions. Keywords: comma separated, Nepali and English both (e.g. <code>विदेश, abroad, malaysia</code>). Max 2 cross-questions per answer, lower priority number is asked first. Placeholders: <code>${esc(PLACEHOLDERS)}</code>`,
    load: db.listRules, save: db.saveRule, del: db.deleteRule,
    defaults: { trigger: 'keywords', after_field: 'reason', priority: 10, active: true },
    columns: [
      { key: 'name', label: 'Rule' },
      { key: 'after_field', label: 'After' },
      { label: 'When', render: r => esc((TRIGGERS.find(t => t[0] === r.trigger) || [, r.trigger])[1]) + (r.keywords ? `<br><small class="muted">${esc(r.keywords)}</small>` : '') + (r.value != null && r.trigger === 'overdue_days_over' ? ` <b>${esc(r.value)}</b>` : '') },
      { key: 'followup_ne', label: 'Cross-question' },
      { label: 'Category', render: r => r.category ? `<span class="pill grey">${esc(catLabel(r.category))}</span>` : '' },
      { label: 'Active', render: r => r.active !== false ? '<span class="pill">On</span>' : '<span class="pill grey">Off</span>' },
    ],
    fields: [
      { key: 'name', label: 'Rule name', required: true },
      { key: 'after_field', label: 'Check after which question', type: 'select', options: fieldOpts },
      { key: 'trigger', label: 'When', type: 'select', options: TRIGGERS },
      { key: 'keywords', label: 'Keywords (for "contains keyword")', type: 'textarea', rows: 2 },
      { key: 'value', label: 'Value (for "overdue days more than")', type: 'number' },
      { key: 'followup_ne', label: 'Cross-question to ask (Nepali)', type: 'textarea', required: true },
      { key: 'category', label: 'Set reason category', type: 'select', options: [['', '— none —'], ...CATEGORIES] },
      { key: 'priority', label: 'Priority (1 = first)', type: 'number' },
      { key: 'active', label: 'Active', type: 'checkbox', checkLabel: 'Use this rule' },
    ],
  });
}

async function branchesTab(view) {
  await crud(view, {
    title: 'Branches',
    intro: 'Branches are also created automatically when you upload members.',
    load: db.listBranches, save: db.saveBranch, del: db.deleteBranch,
    columns: [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Name' }],
    fields: [{ key: 'code', label: 'Branch code', required: true }, { key: 'name', label: 'Branch name', required: true }],
  });
}

async function users(view) {
  await crud(view, {
    title: 'Users',
    intro: db.DEMO
      ? 'Demo users. With Supabase, staff create their own account on the login page and you give them a role and branch here.'
      : 'Branch managers create their account on the login page (Create account). New accounts are <b>pending</b> until you set role = manager and choose their branch here.',
    load: db.listProfiles, save: db.saveProfile, del: null, canAdd: db.DEMO,
    defaults: { role: 'manager' },
    columns: [
      { key: 'full_name', label: 'Name' }, { key: 'email', label: 'Email' },
      { label: 'Role', render: r => `<span class="pill ${r.role === 'pending' ? 'warn' : r.role === 'admin' ? 'danger' : ''}">${esc(r.role)}</span>` },
      { label: 'Branch', render: r => esc(bName(r.branch_id)) },
    ],
    fields: [
      { key: 'full_name', label: 'Full name' },
      ...(db.DEMO ? [{ key: 'email', label: 'Email' }] : []),
      { key: 'role', label: 'Role', type: 'select', options: [['pending', 'pending (no access)'], ['manager', 'Branch manager'], ['admin', 'Admin (IT / Recovery unit)']] },
      { key: 'branch_id', label: 'Branch', type: 'select', options: () => branchOpts('— none —') },
    ],
  });
}

async function settingsTab(view) {
  view.innerHTML = `<div class="card"><h2>Settings</h2>
    <label class="fld"><span>Follow-up cycle (days)</span><input type="number" id="fd" value="${esc(settings.followup_days || 7)}" style="max-width:140px">
    <small>A member counts as "done" if asked within this many days. 7 = weekly follow-up, 30 = monthly.</small></label>
    <button class="btn primary" id="saveS">Save</button></div>`;
  $('#saveS').onclick = async () => { await db.saveSetting('followup_days', parseInt($('#fd').value) || 7); toast('Saved', 'ok'); };
}
