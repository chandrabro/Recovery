import * as db from './db.js';
import * as voice from './voice.js';
import { parseAnswer, evaluateRules, fillTemplate, buildContext } from './rules.js';
import { CATEGORIES } from './seed.js';
import { $, esc, fmtMoney, toast, daysAgoISO, options, formDialog, fmtDateTime } from './ui.js';

const SKIP = Symbol('skip');
const END = Symbol('end');

const settings = Object.assign(
  { voiceName: '', rate: 0.95, autoSpeak: true, autoListen: true, listenLang: 'ne-NP' },
  JSON.parse(localStorage.getItem('ra_voice') || '{}'),
);
const saveSettings = () => localStorage.setItem('ra_voice', JSON.stringify(settings));

let user, branches = [], branchId = null, members = [], recent = [], questions = [], rules = [], followupDays = 7;

/* ------------------------------ start ------------------------------ */
(async () => {
  user = await db.currentUser();
  if (!user || !['manager', 'admin'].includes(user.role)) { location.href = 'index.html'; return; }
  if (db.DEMO) $('#demoBanner').classList.remove('hidden');
  $('#who').textContent = user.full_name || user.email;
  $('#logout').onclick = async () => { await db.signOut(); location.href = 'index.html'; };
  $('#settingsBtn').onclick = openSettings;
  $('#testVoice').onclick = testVoice;

  [branches, questions, rules] = await Promise.all([db.listBranches(), db.listQuestions(), db.listRules()]);
  questions = questions.filter(q => q.active !== false);
  const st = await db.getSettings();
  followupDays = parseInt(st.followup_days) || 7;

  if (user.role === 'admin') {
    $('#adminLink').classList.remove('hidden');
    const sel = $('#branchSel');
    sel.classList.remove('hidden');
    sel.innerHTML = options(branches.map(b => [b.id, b.code + ' – ' + b.name]));
    branchId = branches[0]?.id || null;
    sel.onchange = () => { branchId = sel.value; refresh(); };
  } else {
    branchId = user.branch_id;
    const b = branches.find(x => x.id === branchId);
    $('#who').textContent += b ? ' · ' + b.name : '';
  }

  await voice.loadVoices();
  checkVoice();
  $('#search').oninput = renderList;
  $('#filter').onchange = renderList;
  await refresh();
})().catch(err => toast(err.message, 'err'));

const VOICE_ERR = {
  'no-sound': 'आवाज बजेन (voice did not start)',
  'not-supported': 'यो browser मा AI आवाज छैन',
  'synthesis-failed': 'Voice failed (internet needed for Online voices)',
  'network': 'Internet problem — Online voice could not load',
  'timeout': 'Voice timed out',
  'not-allowed': 'Browser blocked sound — click on the page once and try again',
};
function speakStatus(state, r) {
  const el = $('#speakStatus');
  if (state === 'speaking') { el.className = 'speak-status'; el.textContent = '🔊 AI बोल्दैछ… (AI is speaking)'; return; }
  if (state === 'ok') { el.className = 'speak-status'; el.textContent = settings.autoListen && voice.canListen ? '🎤 अब तपाईं बोल्नुहोस्… (your turn)' : '✍ उत्तर बोल्न 🎤 थिच्नुहोस् वा लेख्नुहोस्'; return; }
  if (state === 'fail') {
    el.className = 'speak-status err';
    el.innerHTML = `⚠ ${esc(VOICE_ERR[r?.error] || ('Voice error: ' + (r?.error || '?')))}. ` +
      `Check speaker volume, use <b>Microsoft Edge</b>, then press 🔊 Test voice or ⚙ Voice to choose another voice. Mic not started.`;
    return;
  }
  el.className = 'speak-status hidden';
}

async function testVoice() {
  const r = await voice.speak('नमस्ते। म असुली सहायक हुँ। मेरो आवाज सुनिन्छ भने ठिक छ।', settings);
  if (r.ok) toast('✓ Voice working: ' + r.voice, 'ok');
  else toast('✗ ' + (VOICE_ERR[r.error] || r.error) + ' — try another voice in ⚙ Voice', 'err');
}

function checkVoice() {
  const w = $('#voiceWarn');
  const msgs = [];
  if (!voice.hasNepaliVoice()) msgs.push('नेपाली आवाज भेटिएन। Microsoft Edge मा खोल्नुहोस् (Hemkala / Sagar voice)। अहिले अर्को आवाज प्रयोग हुनेछ।');
  if (!voice.canListen) msgs.push('यो browser ले आवाज बुझ्दैन — उत्तर टाइप गर्नुहोस्, वा Edge/Chrome प्रयोग गर्नुहोस्।');
  if (msgs.length) { w.innerHTML = msgs.map(esc).join('<br>'); w.classList.remove('hidden'); }
}

async function refresh() {
  if (!branchId) { $('#memberTable').innerHTML = '<tr><td>No branch assigned. Ask admin.</td></tr>'; return; }
  [members, recent] = await Promise.all([
    db.listMembers(branchId),
    db.listSessions({ branch_id: branchId, from: daysAgoISO(followupDays) }),
  ]);
  renderList();
}

function doneMap() {
  const m = {};
  for (const s of recent) if (!m[s.member_code]) m[s.member_code] = s;
  return m;
}

function renderList() {
  const done = doneMap();
  const q = $('#search').value.trim().toLowerCase();
  const f = $('#filter').value;
  const pending = members.filter(m => !done[m.member_code]);
  const totalOverdue = members.reduce((a, m) => a + Number(m.overdue_amount || 0), 0);
  const promised = Object.values(done).reduce((a, s) => a + Number(s.promise_amount || 0), 0);
  $('#stats').innerHTML = `
    <div class="stat"><span>Overdue members</span><b>${members.length}</b></div>
    <div class="stat"><span>बाँकी / Pending (last ${followupDays} days)</span><b>${pending.length}</b></div>
    <div class="stat"><span>Total overdue</span><b>${fmtMoney(totalOverdue)}</b></div>
    <div class="stat"><span>Promised (this cycle)</span><b>${fmtMoney(promised)}</b></div>`;
  let rows = members;
  if (f === 'pending') rows = pending;
  if (f === 'done') rows = members.filter(m => done[m.member_code]);
  if (q) rows = rows.filter(m => (m.name + ' ' + m.member_code + ' ' + (m.center || '')).toLowerCase().includes(q));
  $('#memberTable').innerHTML = `<thead><tr><th>Code</th><th>Name</th><th>Center</th><th class="num">Overdue</th><th class="num">Days</th><th>Status</th><th></th></tr></thead><tbody>
    ${rows.map(m => {
      const s = done[m.member_code];
      const days = Number(m.overdue_days || 0);
      return `<tr><td>${esc(m.member_code)}</td><td>${esc(m.name)}</td><td class="muted">${esc(m.center || '')}</td>
        <td class="num">${fmtMoney(m.overdue_amount)}</td>
        <td class="num"><span class="pill ${days > 90 ? 'danger' : days > 30 ? 'warn' : 'grey'}">${days}</span></td>
        <td>${s ? `<span class="pill">✓ ${esc(fmtDateTime(s.created_at))}</span>` : '<span class="pill grey">बाँकी</span>'}</td>
        <td><button class="btn primary sm" data-id="${esc(m.id)}">${s ? 'फेरि सोध्नुहोस्' : '▶ सुरु'}</button></td></tr>`;
    }).join('') || '<tr><td colspan="7" class="muted">No members here.</td></tr>'}</tbody>`;
  $('#memberTable').querySelectorAll('button[data-id]').forEach(b => {
    b.onclick = () => runInterview(members.find(m => m.id === b.dataset.id));
  });
}

/* ------------------------------ voice settings ------------------------------ */
async function openSettings() {
  const vs = voice.allVoices();
  const sorted = [...vs.filter(v => /^ne/i.test(v.lang)), ...vs.filter(v => /^hi/i.test(v.lang)), ...vs.filter(v => !/^(ne|hi)/i.test(v.lang))];
  const vopts = [['', 'Auto (Nepali if available)'], ...sorted.map(v => [v.name, `${/^ne/i.test(v.lang) ? '★ ' : ''}${v.name} (${v.lang})${v.localService ? '' : ' – online'}`])];
  const r = await formDialog('Voice settings / आवाज सेटिङ', [
    { key: 'voiceName', label: 'AI voice', type: 'select', options: vopts, help: 'Edge: Microsoft Hemkala / Sagar Online (Natural) - Nepali' },
    { key: 'rate', label: 'Speed (0.6 – 1.4)', type: 'number' },
    { key: 'autoSpeak', label: 'AI reads questions aloud', type: 'checkbox' },
    { key: 'autoListen', label: 'Start microphone automatically after each question', type: 'checkbox' },
    { key: 'listenLang', label: 'Answer language (speech recognition)', type: 'select', options: [['ne-NP', 'नेपाली (ne-NP)'], ['en-IN', 'English (India)'], ['hi-IN', 'Hindi']] },
  ], settings);
  if (!r) return;
  Object.assign(settings, r, { rate: Math.min(1.4, Math.max(0.6, Number(r.rate) || 0.95)) });
  saveSettings();
  testVoice();
}

/* ------------------------------ interview ------------------------------ */
let resolver = null, listener = null, listening = false, currentText = '';

function show(view) {
  for (const v of ['listView', 'interviewView', 'summaryView']) $('#' + v).classList.toggle('hidden', v !== view);
  window.scrollTo(0, 0);
}

function bubble(kind, text, label = '') {
  const d = document.createElement('div');
  d.className = 'bubble ' + kind;
  d.innerHTML = (label ? `<small>${esc(label)}</small>` : '') + esc(text);
  $('#chat').appendChild(d);
  $('#chat').scrollTop = $('#chat').scrollHeight;
}

function setMic(on) {
  listening = on;
  const b = $('#micBtn');
  b.classList.toggle('on', on);
  b.textContent = on ? '⏹ सुन्दैछ… रोक्नुहोस्' : '🎤 बोल्नुहोस्';
}

function startListening() {
  if (!voice.canListen || listening) return;
  const base = $('#answer').value.trim();
  listener = voice.createListener({
    lang: settings.listenLang,
    onText: t => { $('#answer').value = (base ? base + ' ' : '') + t; },
    onEnd: () => setMic(false),
    onError: e => {
      setMic(false);
      if (e === 'not-allowed') toast('Microphone blocked. Allow mic in browser settings.', 'err');
      else if (e !== 'no-speech' && e !== 'aborted') toast('Voice error: ' + e + ' — please type the answer.', 'err');
    },
  });
  if (!listener) return;
  setMic(true);
  listener.start();
}
function stopListening() { if (listener) listener.stop(); setMic(false); }

function giveAnswer(val) {
  if (!resolver) return;
  const r = resolver; resolver = null;
  stopListening();
  r(val);
}

async function ask(text, { followup = false, label = '' } = {}) {
  currentText = text;
  bubble('ai' + (followup ? ' fu' : ''), text, label || (followup ? 'Cross-question / थप प्रश्न' : 'AI'));
  $('#answer').value = '';
  stopListening();
  const p = new Promise(r => { resolver = r; });
  let spoke = { ok: true };
  if (settings.autoSpeak) {
    speakStatus('speaking');
    $('#micBtn').disabled = true;
    spoke = await voice.speak(text, settings);
    $('#micBtn').disabled = false;
    speakStatus(spoke.ok ? 'ok' : 'fail', spoke);
  } else speakStatus('ok');
  // Mic starts only after the AI has really finished speaking
  if (resolver && spoke.ok && settings.autoListen) startListening();
  $('#answer').focus();
  return p;
}

$('#micBtn').onclick = () => (listening ? stopListening() : startListening());
$('#repeatBtn').onclick = async () => {
  stopListening();
  speakStatus('speaking');
  const r = await voice.speak(currentText, settings);
  speakStatus(r.ok ? 'ok' : 'fail', r);
  if (r.ok && resolver && settings.autoListen) startListening();
};
$('#skipBtn').onclick = () => { bubble('me', '(छोडियो / skipped)'); giveAnswer(SKIP); };
$('#sendBtn').onclick = sendAnswer;
$('#answer').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendAnswer(); } });
$('#endBtn').onclick = () => {
  if (!confirm('Interview बन्द गर्ने? अहिलेसम्मको उत्तर सेभ हुँदैन।')) return;
  voice.stopSpeaking(); giveAnswer(END); show('listView');
};
function sendAnswer() {
  const v = $('#answer').value.trim();
  if (!v) { toast('उत्तर बोल्नुहोस् वा लेख्नुहोस्'); return; }
  bubble('me', v);
  $('#answer').value = '';
  giveAnswer(v);
}

async function runInterview(member) {
  $('#chat').innerHTML = '';
  $('#ivTitle').textContent = `${member.name} (${member.member_code})`;
  const prev = await db.lastSessionFor(member.member_code);
  $('#memberCard').innerHTML = `
    <div><span>Overdue / बक्यौता</span><b>${fmtMoney(member.overdue_amount)}</b></div>
    <div><span>Days / दिन</span><b>${esc(member.overdue_days)}</b></div>
    <div><span>Loan / कर्जा</span><b>${fmtMoney(member.loan_amount)}</b></div>
    <div><span>Center</span><b>${esc(member.center || '—')}</b></div>
    <div><span>Phone</span><b>${esc(member.phone || '—')}</b></div>
    <div><span>Last promise / पहिलेको वाचा</span><b>${prev ? esc((prev.promise_date_text || prev.promise_date || '—') + ' · ' + fmtMoney(prev.promise_amount)) : '—'}</b></div>`;
  show('interviewView');

  const st = { member, prev, answers: {}, raw: {}, qa: [], fired: new Set(), category: null };
  let ctx = buildContext(member, prev, st.answers);

  for (const q of questions) {
    const text = fillTemplate(q.text_ne, ctx);
    let a = await ask(text);
    if (a === END) return;
    let parsed = a === SKIP ? { value: null } : parseAnswer(q, a, member);
    if (a !== SKIP && parsed.needsReask) {
      const re = await ask(parsed.reask, { followup: true, label: 'स्पष्ट पार्नुहोस् / Clarify' });
      if (re === END) return;
      st.qa.push({ q: text, a, field: q.field });
      if (re !== SKIP) {
        parsed = parseAnswer(q, re, member);
        st.qa.push({ q: parsed.reask || 'Clarify', a: re, field: q.field, followup: true, rule: 'clarify' });
        a = a + ' / ' + re;
      }
    } else {
      st.qa.push({ q: text, a: a === SKIP ? '' : a, field: q.field });
    }
    st.raw[q.field] = a === SKIP ? '' : a;
    st.answers[q.field] = parsed.value;
    ctx = buildContext(member, prev, st.answers);

    if (a === SKIP) continue;
    const { followups, category } = evaluateRules(rules, q.field, a, st);
    if (category && !st.category) st.category = category;
    for (const r of followups) {
      const ft = fillTemplate(r.followup_ne, ctx);
      const fa = await ask(ft, { followup: true });
      if (fa === END) return;
      st.qa.push({ q: ft, a: fa === SKIP ? '' : fa, field: q.field, followup: true, rule: r.name });
    }
  }
  speakStatus('');
  bubble('ai', 'धन्यवाद! अब तलको सारांश जाँचेर Save गर्नुहोस्।');
  if (settings.autoSpeak) voice.speak('धन्यवाद! अब सारांश जाँचेर सेभ गर्नुहोस्।', settings);
  showSummary(st);
}

/* ------------------------------ summary + save ------------------------------ */
function showSummary(st) {
  const { member, answers, raw } = st;
  const pd = answers.promise_date || {};
  let category = st.category || (answers.promise_amount > 0 ? 'willing_to_pay' : 'other');
  const followNotes = st.qa.filter(x => x.followup && x.a).map(x => `${x.q} → ${x.a}`).join('\n');
  $('#sumForm').innerHTML = `
    <div class="member-card" style="margin-bottom:12px">
      <div><span>Member</span><b>${esc(member.name)} (${esc(member.member_code)})</b></div>
      <div><span>Overdue</span><b>${fmtMoney(member.overdue_amount)} · ${esc(member.overdue_days)} days</b></div>
    </div>
    <label class="fld"><span>सम्पर्क भयो? / Contacted</span><select name="contacted">${options([['yes', 'हो / Yes'], ['no', 'छैन / No'], ['', '—']], answers.contacted || '')}</select></label>
    <label class="fld"><span>कारण वर्ग / Reason category</span><select name="category">${options(CATEGORIES, category)}</select></label>
    <label class="fld"><span>कारण / Reason</span><textarea name="reason" rows="2">${esc(raw.reason || '')}</textarea></label>
    <div class="row">
      <label class="fld grow"><span>तिर्ने मिति (भनेको) / Promise date (said)</span><input name="promise_date_text" value="${esc(pd.text || raw.promise_date || '')}"></label>
      <label class="fld grow"><span>मिति (AD) / Date</span><input type="date" name="promise_date" value="${esc(pd.iso || '')}"></label>
      <label class="fld grow"><span>रकम / Promise amount</span><input type="number" name="promise_amount" value="${answers.promise_amount ?? ''}"></label>
    </div>
    <label class="fld"><span>अर्को कदम / Next action</span><textarea name="next_action" rows="2">${esc(raw.next_action || '')}</textarea></label>
    <label class="fld"><span>थप प्रश्नका उत्तर / Cross-question answers</span><textarea name="followups" rows="3">${esc(followNotes)}</textarea></label>
    <label class="fld"><span>कैफियत / Remarks</span><textarea name="remarks" rows="2">${esc(raw.remarks || '')}</textarea></label>
    <div class="row end"><button type="button" class="btn" id="cancelSum">Discard</button><button class="btn primary big">💾 Save</button></div>`;
  $('#sumQA').innerHTML = st.qa.map(x => `<div class="qa-item"><div class="q ${x.followup ? 'fu' : ''}">${esc(x.q)}</div><div>${esc(x.a || '—')}</div></div>`).join('');
  show('summaryView');
  $('#cancelSum').onclick = () => { if (confirm('Discard this interview?')) show('listView'); };
  $('#sumForm').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const extra = {};
    for (const q of questions) if (!['contacted', 'reason', 'promise_date', 'promise_amount', 'next_action', 'remarks'].includes(q.field)) extra[q.field] = raw[q.field] || '';
    if (f.followups.value.trim()) extra.followup_notes = f.followups.value.trim();
    const b = branches.find(x => x.id === member.branch_id);
    try {
      await db.insertSession({
        member_id: member.id, member_code: member.member_code, member_name: member.name, branch_id: member.branch_id,
        manager_id: user.id, manager_name: user.full_name || user.email,
        overdue_amount: member.overdue_amount, overdue_days: member.overdue_days,
        contacted: f.contacted.value || null, category: f.category.value, reason: f.reason.value.trim() || null,
        promise_date_text: f.promise_date_text.value.trim() || null, promise_date: f.promise_date.value || null,
        promise_amount: f.promise_amount.value === '' ? null : Number(f.promise_amount.value),
        next_action: f.next_action.value.trim() || null, remarks: f.remarks.value.trim() || null,
        qa: st.qa, extra,
      });
      toast(`Saved ✓ ${member.name}${b ? ' · ' + b.name : ''}`, 'ok');
      show('listView');
      await refresh();
    } catch (err) { toast(err.message, 'err'); }
  };
}
