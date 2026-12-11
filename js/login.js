import * as db from './db.js';
import { CONFIG } from './config.js';
import { $, esc, toast } from './ui.js';

$('#org').textContent = CONFIG.ORG_NAME;
const box = $('#box');

function go(user) {
  if (!user) return false;
  if (user.role === 'admin') location.href = 'admin.html';
  else if (user.role === 'manager') location.href = 'manager.html';
  else {
    box.innerHTML = `<h2>Waiting for approval</h2>
      <p>तपाईंको खाता बनेको छ। Admin ले तपाईंलाई शाखा र भूमिका (role) दिएपछि मात्र प्रयोग गर्न सकिन्छ।</p>
      <p class="muted">${esc(user.email || '')}</p>
      <button class="btn" id="out">Logout</button>`;
    $('#out').onclick = async () => { await db.signOut(); location.reload(); };
  }
  return true;
}

async function demoScreen() {
  const profiles = await db.listProfiles();
  const branches = await db.listBranches();
  const bname = id => branches.find(b => b.id === id)?.name || '';
  box.innerHTML = `<div class="banner"><b>DEMO MODE</b> — Supabase is not connected yet, so data is saved only in this browser. Use it to test the voice and questions.</div>
    <label class="fld"><span>Login as</span>
      <select id="who">${profiles.map(p => `<option value="${esc(p.id)}">${esc(p.full_name)} ${p.role === 'manager' ? '— ' + esc(bname(p.branch_id)) : ''}</option>`).join('')}</select></label>
    <button class="btn primary big" id="enter" style="width:100%">Enter</button>`;
  $('#enter').onclick = async () => { await db.demoLogin($('#who').value); go(await db.currentUser()); };
}

function realScreen(mode = 'login') {
  box.innerHTML = `<h2>${mode === 'login' ? 'Login / लगइन' : 'Create account / खाता बनाउनुहोस्'}</h2>
    <form id="f">
      ${mode === 'signup' ? '<label class="fld"><span>Full name / पूरा नाम</span><input name="name" required></label>' : ''}
      <label class="fld"><span>Email</span><input name="email" type="email" required autocomplete="username"></label>
      <label class="fld"><span>Password</span><input name="pw" type="password" required minlength="6" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></label>
      <button class="btn primary big" style="width:100%">${mode === 'login' ? 'Login' : 'Create account'}</button>
    </form>
    <p class="muted" style="margin-top:14px">${mode === 'login'
      ? 'New branch manager? <a href="#" id="sw">Create account</a>'
      : 'Already have an account? <a href="#" id="sw">Login</a>'}</p>`;
  $('#sw').onclick = e => { e.preventDefault(); realScreen(mode === 'login' ? 'signup' : 'login'); };
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    try {
      if (mode === 'login') await db.signIn(f.email.value.trim(), f.pw.value);
      else {
        const r = await db.signUp(f.email.value.trim(), f.pw.value, f.name.value.trim());
        if (!r.session) { toast('Account created. Check your email to confirm, then login.', 'ok'); realScreen('login'); return; }
      }
      go(await db.currentUser());
    } catch (err) { toast(err.message, 'err'); }
  };
}

(async () => {
  try {
    if (db.DEMO) { const u = await db.currentUser(); if (!go(u)) await demoScreen(); }
    else { const u = await db.currentUser(); if (!go(u)) realScreen(); }
  } catch (err) { box.textContent = 'Error: ' + err.message; }
})();
