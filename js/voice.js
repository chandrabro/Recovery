// Free browser voice: Microsoft Nepali voices in Edge (AI speaks) + browser speech recognition (manager answers).

let voices = [];
let keep = []; // keep utterances alive (Chrome/Edge bug: garbage-collected utterances go silent)
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

export function loadVoices() {
  return new Promise(resolve => {
    if (!canSpeak) return resolve([]);
    const got = () => { voices = speechSynthesis.getVoices(); return voices; };
    if (got().length) return resolve(voices);
    speechSynthesis.onvoiceschanged = () => resolve(got());
    setTimeout(() => resolve(got()), 2500);
  });
}

export function allVoices() { return voices; }
export function hasNepaliVoice() { return voices.some(v => /^ne/i.test(v.lang)); }

export function pickVoice(name) {
  return voices.find(v => v.name === name)
    || voices.find(v => /^ne/i.test(v.lang) && /online|natural/i.test(v.name))
    || voices.find(v => /^ne/i.test(v.lang))
    || voices.find(v => /^hi/i.test(v.lang))
    || null;
}

// Other voices to try if the chosen one stays silent
function fallbacks(first) {
  const list = [
    ...voices.filter(v => /^ne/i.test(v.lang)),
    ...voices.filter(v => /^hi/i.test(v.lang) && v.localService),
    ...voices.filter(v => /^hi/i.test(v.lang)),
  ];
  return [...new Set(list)].filter(v => v !== first);
}

export let lastResult = null;

function speakOnce(text, v, rate) {
  return new Promise(resolve => {
    const synth = speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'ne-NP'; }
    u.rate = rate;
    u.volume = 1;
    keep.push(u);
    let started = false, done = false;
    const finish = r => {
      if (done) return; done = true;
      clearTimeout(t1); clearTimeout(t2);
      keep = keep.filter(x => x !== u);
      resolve({ voice: v ? v.name : 'default', ...r });
    };
    u.onstart = () => { started = true; };
    u.onend = () => finish(started ? { ok: true } : { ok: false, error: 'no-sound' });
    u.onerror = e => finish({ ok: false, error: e.error || 'error', started });
    synth.resume();
    synth.speak(u);
    // Online (Natural) voices need internet; if nothing starts in 6s treat as failed
    const t1 = setTimeout(() => { if (!started && !synth.speaking) { synth.cancel(); finish({ ok: false, error: 'no-sound' }); } }, 6000);
    // never block the interview forever
    const t2 = setTimeout(() => finish({ ok: started, error: started ? undefined : 'timeout' }), Math.max(15000, text.length * 220));
  });
}

// Speaks text. Returns {ok, voice, error}. Tries other Nepali/Hindi voices if the first one is silent.
export async function speak(text, { voiceName = '', rate = 0.95 } = {}) {
  if (!canSpeak || !text) return (lastResult = { ok: false, error: 'not-supported' });
  if (!voices.length) await loadVoices();
  const synth = speechSynthesis;
  if (synth.speaking || synth.pending) { synth.cancel(); await sleep(200); }
  const first = pickVoice(voiceName);
  let r = await speakOnce(text, first, rate);
  if (!r.ok && !['interrupted', 'canceled'].includes(r.error)) {
    for (const v of fallbacks(first)) {
      synth.cancel(); await sleep(150);
      r = await speakOnce(text, v, rate);
      if (r.ok || ['interrupted', 'canceled'].includes(r.error)) break;
    }
  }
  return (lastResult = r);
}

export function stopSpeaking() { if (canSpeak) speechSynthesis.cancel(); }

export const canListen = typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

export function createListener({ lang = 'ne-NP', onText, onEnd, onError } = {}) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return null;
  const r = new R();
  r.lang = lang;
  r.interimResults = true;
  r.continuous = true;
  let finalText = '';
  r.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const tr = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += tr + ' ';
      else interim += tr;
    }
    onText && onText((finalText + interim).trim());
  };
  r.onerror = e => onError && onError(e.error || 'error');
  r.onend = () => onEnd && onEnd(finalText.trim());
  return {
    start() { finalText = ''; try { r.start(); } catch (e) { onError && onError(e.message); } },
    stop() { try { r.stop(); } catch (e) { /* ignore */ } },
  };
}
