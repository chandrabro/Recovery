// Free browser voice: Microsoft Nepali voices in Edge (speech) + browser speech recognition.

let voices = [];

export function loadVoices() {
  return new Promise(resolve => {
    if (!('speechSynthesis' in window)) return resolve([]);
    const got = () => { voices = speechSynthesis.getVoices(); return voices; };
    if (got().length) return resolve(voices);
    speechSynthesis.onvoiceschanged = () => resolve(got());
    setTimeout(() => resolve(got()), 2000);
  });
}

export function allVoices() { return voices; }

export function pickVoice(name) {
  return voices.find(v => v.name === name)
    || voices.find(v => /^ne/i.test(v.lang) && /online|natural/i.test(v.name))
    || voices.find(v => /^ne/i.test(v.lang))
    || voices.find(v => /^hi/i.test(v.lang))
    || null;
}

export function hasNepaliVoice() { return voices.some(v => /^ne/i.test(v.lang)); }

export function speak(text, { voiceName = '', rate = 0.95 } = {}) {
  return new Promise(resolve => {
    if (!('speechSynthesis' in window) || !text) return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(voiceName);
    if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'ne-NP'; }
    u.rate = rate;
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    u.onend = finish; u.onerror = finish;
    speechSynthesis.speak(u);
    // safety: never block the interview if the voice engine hangs
    setTimeout(finish, Math.max(8000, text.length * 180));
  });
}

export function stopSpeaking() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }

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
