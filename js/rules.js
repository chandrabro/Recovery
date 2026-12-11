// Cross-question engine: no AI API, only rules you control in the admin panel.
// Understands Nepali (Devanagari) and English/romanised answers.

const NE_DIGITS = '०१२३४५६७८९';

export function toLatinDigits(s) {
  return String(s ?? '').replace(/[०-९]/g, d => String(NE_DIGITS.indexOf(d)));
}

export function norm(s) {
  return toLatinDigits(String(s ?? '').toLowerCase())
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/[।॥,!?;:"'()\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function localISO(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// Does normalised text contain a word/phrase?
export function hasPhrase(t, phrase) {
  const p = norm(phrase);
  if (!p) return false;
  if (p.includes(' ')) return t.includes(p);
  const tokens = t.split(' ');
  if (/^[a-z0-9.]+$/.test(p)) return tokens.includes(p) || (p.length >= 4 && tokens.some(x => x.startsWith(p)));
  // Devanagari: match start of a word (handles suffixes like विदेशमा, बिरामीले)
  if (p.length <= 2) return tokens.includes(p);
  return tokens.some(x => x.startsWith(p)) || t.includes(p);
}

const NO_WORDS = ['छैन', 'भेटिएन', 'भेटिनँ', 'गरेन', 'गरेनन्', 'गरिएन', 'सम्पर्क भएन', 'छैनन्', 'भएन', 'गरिन', 'गरिनँ', 'गरेको छैन', 'सकिन', 'सकिनँ', 'होइन', 'हैन', 'नाइँ', 'नाई', 'मानेनन्', 'दिएनन्',
  'no', 'not', 'nope', 'chaina', 'chhaina', 'bhayena', 'garina', 'haina', 'hoina'];
const YES_WORDS = ['हो', 'हजुर', 'गरेँ', 'गरें', 'गरे', 'गरेको छु', 'भयो', 'भेटेँ', 'भेटें', 'छ', 'अँ', 'ठिक', 'ठीक',
  'yes', 'yeah', 'ho', 'hajur', 'gare', 'bhayo', 'haan', 'done', 'ok'];

export function parseYesNo(text) {
  const t = norm(text);
  if (!t) return null;
  if (NO_WORDS.some(w => hasPhrase(t, w))) return 'no';
  if (YES_WORDS.some(w => hasPhrase(t, w))) return 'yes';
  return null;
}

const NONE_WORDS = ['थाहा छैन', 'थाहा भएन', 'छैन', 'भएन', 'दिएनन्', 'मानेनन्', 'गरेको छैन', 'केही छैन', 'none', 'no', 'unknown', "don't know", 'dont know', 'thaha chaina'];
export function isNoneAnswer(text) {
  const t = norm(text);
  return NONE_WORDS.some(w => hasPhrase(t, w)) && !/\d/.test(t);
}

const NUM_WORDS = {
  'एक': 1, 'दुई': 2, 'दुइ': 2, 'तीन': 3, 'तिन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'सात': 7, 'आठ': 8, 'नौ': 9,
  'दस': 10, 'दश': 10, 'पन्ध्र': 15, 'बीस': 20, 'बिस': 20, 'पच्चीस': 25, 'पच्चिस': 25, 'तीस': 30, 'तिस': 30, 'चालीस': 40, 'चालिस': 40,
  'पचास': 50, 'साठी': 60, 'सत्तरी': 70, 'असी': 80, 'नब्बे': 90, 'डेढ': 1.5, 'अढाई': 2.5, 'अढाइ': 2.5,
  'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
  'twenty': 20, 'thirty': 30, 'forty': 40, 'fifty': 50,
};
const MULT = {
  'सय': 100, 'सये': 100, 'हजार': 1000, 'हजारा': 1000, 'लाख': 100000, 'करोड': 10000000,
  'hundred': 100, 'thousand': 1000, 'hajar': 1000, 'hazar': 1000, 'lakh': 100000, 'lac': 100000, 'k': 1000,
};

// "५ हजार ५ सय" -> 5500, "पाँच हजार" -> 5000, "रु 12,500" -> 12500, "पुरै" -> overdue
export function parseAmount(text, overdue = null) {
  const t = norm(text);
  if (!t) return null;
  if ((/(पुरै|पूरै|पूरा|सबै|जम्मै)/.test(t) || /\b(full|sabai|purai|all)\b/.test(t)) && overdue) return Number(overdue);
  let total = 0, current = null, found = false;
  for (const raw of t.split(' ')) {
    const m = raw.match(/(\d+(?:\.\d+)?)/);
    let num = null;
    if (m) num = parseFloat(m[1]);
    else if (raw in NUM_WORDS) num = NUM_WORDS[raw];
    const suffix = m ? raw.slice(raw.indexOf(m[1]) + m[1].length) : '';
    const mult = MULT[raw] ?? (suffix && MULT[suffix]);
    if (num !== null) {
      if (current !== null) total += current;
      current = num; found = true;
      if (mult) { total += current * mult; current = null; }
    } else if (MULT[raw]) {
      total += (current ?? 1) * MULT[raw]; current = null; found = true;
    }
  }
  if (current !== null) total += current;
  return found && total > 0 ? Math.round(total) : null;
}

const BS_MONTHS = ['बैशाख', 'वैशाख', 'जेठ', 'असार', 'साउन', 'श्रावण', 'भदौ', 'असोज', 'आश्विन', 'कात्तिक', 'कार्तिक',
  'मंसिर', 'मङ्सिर', 'पुस', 'पौष', 'माघ', 'फागुन', 'फाल्गुन', 'चैत', 'चैत्र',
  'baisakh', 'jestha', 'asar', 'shrawan', 'bhadra', 'ashoj', 'kartik', 'mangsir', 'poush', 'magh', 'falgun', 'chaitra'];

// Returns { has: bool, iso: 'YYYY-MM-DD' | null }
export function parseDate(text, today = new Date()) {
  const t = norm(text).split(' ').map(w => (w in NUM_WORDS ? String(NUM_WORDS[w]) : w)).join(' ');
  if (!t) return { has: false, iso: null };
  const plus = n => { const d = new Date(today); d.setDate(d.getDate() + n); return { has: true, iso: localISO(d) }; };
  const iso = t.match(/\b(20\d\d)[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (iso) {
    const y = +iso[1];
    if (y < 2060) return { has: true, iso: `${y}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}` };
    return { has: true, iso: null }; // Nepali (BS) date — kept as text
  }
  let m;
  if ((m = t.match(/(\d+)\s*(दिन|din|day)/))) return plus(+m[1]);
  if ((m = t.match(/(\d+)\s*(हप्ता|hapta|week)/))) return plus(+m[1] * 7);
  if ((m = t.match(/(\d+)\s*(महिना|mahina|month)/))) return plus(+m[1] * 30);
  const rel = [
    ['पर्सि', 2], ['पर्सी', 2], ['parsi', 2], ['day after tomorrow', 2],
    ['भोलि', 1], ['भोली', 1], ['bholi', 1], ['tomorrow', 1],
    ['आज', 0], ['aaja', 0], ['today', 0],
    ['अर्को हप्ता', 7], ['यो हप्ता', 3], ['next week', 7], ['arko hapta', 7],
    ['अर्को महिना', 30], ['next month', 30], ['arko mahina', 30], ['महिनाको अन्त', 25],
  ];
  for (const [w, n] of rel) if (hasPhrase(t, w)) return plus(n);
  if (BS_MONTHS.some(mo => hasPhrase(t, mo)) || /\d/.test(t)) return { has: true, iso: null };
  return { has: false, iso: null };
}

export function fmtNum(n) {
  if (n === null || n === undefined || n === '') return '—';
  return Number(n).toLocaleString('en-IN');
}

export function fillTemplate(text, ctx) {
  return String(text ?? '').replace(/\{(\w+)\}/g, (_, k) => {
    const v = ctx[k];
    if (v === null || v === undefined || v === '') return '—';
    return typeof v === 'number' ? fmtNum(v) : String(v);
  });
}

export function buildContext(member, prev, answers = {}) {
  const overdue = Number(member.overdue_amount || 0);
  const promised = answers.promise_amount ?? null;
  return {
    name: member.name,
    code: member.member_code,
    overdue,
    days: Number(member.overdue_days || 0),
    loan: Number(member.loan_amount || 0),
    center: member.center || '',
    promise_amount: promised,
    remaining: promised !== null ? Math.max(overdue - promised, 0) : null,
    last_promise_date: prev ? (prev.promise_date || prev.promise_date_text || null) : null,
    last_promise_amount: prev ? prev.promise_amount ?? null : null,
  };
}

function ruleMatches(rule, field, answerText, st, today) {
  const t = norm(answerText);
  const member = st.member;
  switch (rule.trigger) {
    case 'keywords':
      if (!t) return false;
      return String(rule.keywords || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean).some(k => hasPhrase(t, k));
    case 'answer_no':
      return parseYesNo(answerText) === 'no';
    case 'answer_yes':
      return parseYesNo(answerText) === 'yes';
    case 'promise_less_than_overdue': {
      const a = st.answers.promise_amount;
      return a !== null && a !== undefined && a > 0 && a < Number(member.overdue_amount || 0);
    }
    case 'previous_promise_broken': {
      const p = st.prev;
      return !!(p && p.promise_date && p.promise_date < today);
    }
    case 'overdue_days_over':
      return Number(member.overdue_days || 0) > Number(rule.value || 0);
    default:
      return false;
  }
}

// Decide which cross-questions to ask after an answer.
// st = { member, prev, answers, fired: Set }
export function evaluateRules(rules, field, answerText, st, { maxPerField = 2, today = localISO() } = {}) {
  const list = (rules || [])
    .filter(r => r.active !== false && (r.after_field === field || r.after_field === 'any'))
    .filter(r => !st.fired.has(r.id || r.name))
    .sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10));
  const followups = [];
  let category = null;
  for (const r of list) {
    if (!ruleMatches(r, field, answerText, st, today)) continue;
    if (r.category && !category) category = r.category;
    if (followups.length < maxPerField) {
      followups.push(r);
      st.fired.add(r.id || r.name);
    }
  }
  return { followups, category };
}

// Parse a main-question answer according to its type.
export function parseAnswer(q, text, member) {
  const ans = String(text ?? '').trim();
  switch (q.qtype) {
    case 'yesno': {
      const v = parseYesNo(ans);
      return { value: v, needsReask: v === null, reask: 'माफ गर्नुहोस्, कृपया हो वा छैन भनेर भन्नुहोस्।' };
    }
    case 'amount': {
      if (isNoneAnswer(ans)) return { value: null, needsReask: false };
      const v = parseAmount(ans, member?.overdue_amount);
      return { value: v, needsReask: v === null, reask: 'रकम बुझिएन। कृपया अंकमा भन्नुहोस्, जस्तै पाँच हजार।' };
    }
    case 'date': {
      if (isNoneAnswer(ans)) return { value: { text: ans, iso: null }, needsReask: false };
      const d = parseDate(ans);
      return { value: { text: ans, iso: d.iso }, needsReask: !d.has, reask: 'ठ्याक्कै कुन मिति, वा कति दिनभित्र तिर्छु भन्नुभयो?' };
    }
    default:
      return { value: ans, needsReask: q.required !== false && ans.length < 2, reask: 'कृपया अलि विस्तारमा भन्नुहोस्।' };
  }
}
