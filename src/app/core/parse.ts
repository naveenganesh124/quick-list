// Natural-language helpers: dates, tasks and grocery phrases.

export const uid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const isoDate = (d: Date): string =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

export const addDays = (n: number): string => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return isoDate(d);
};

export interface ParsedTask {
  t: string;
  due: string;
  time: string;
}


// ---------- typo / short-form tolerance ----------
/** Edit distance where swapping two neighbouring letters counts as one mistake. */
function distance(a: string, b: string): number {
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) d[i][j] = i === 0 ? j : 0;
  }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Closest vocabulary word, allowing 1 mistake (5-7 letters) or 2 (8+ letters). Shorter words must match exactly. */
function closest(word: string, vocab: readonly string[]): string | null {
  if (word.length < 5) return null;
  const limit = word.length >= 8 ? 2 : 1;
  let best: string | null = null;
  let bestD = limit + 1;
  for (const v of vocab) {
    if (Math.abs(v.length - word.length) > limit) continue;
    const dd = distance(word, v);
    if (dd < bestD) {
      bestD = dd;
      best = v;
    } else if (dd === bestD) best = null; // tie: do not guess
  }
  return bestD <= limit ? best : null;
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DATE_VOCAB = ['tomorrow', 'yesterday', 'today', 'tonight', ...DAY_NAMES];
const DATE_ALIAS: Record<string, string> = {
  tmrw: 'tomorrow', tmr: 'tomorrow', tmrow: 'tomorrow', tomrw: 'tomorrow', tomo: 'tomorrow', tom0: 'tomorrow', '2moro': 'tomorrow', '2morrow': 'tomorrow', '2mrw': 'tomorrow', tomm: 'tomorrow',
  yest: 'yesterday', yday: 'yesterday', ystday: 'yesterday', ystrday: 'yesterday', yestrday: 'yesterday', ytd: 'yesterday',
  tdy: 'today', '2day': 'today', '2dy': 'today',
  tonite: 'tonight', tonit: 'tonight', '2nite': 'tonight', '2night': 'tonight',
  nxt: 'next', wk: 'week', wks: 'weeks', nxtwk: 'next week',
  mon: 'monday', tue: 'tuesday', tues: 'tuesday', wed: 'wednesday', weds: 'wednesday', thu: 'thursday', thur: 'thursday', thurs: 'thursday', fri: 'friday', sat: 'saturday', sun: 'sunday',
  noon: '12 pm', midnight: '12 am', 'p.m.': 'pm', 'a.m.': 'am', 'p.m': 'pm', 'a.m': 'am',
};
// Short day names that are also ordinary words ("sat", "sun", "wed", "mon") only count after on / next / this / by / every.
const SHORT_DAYS = new Set(['mon', 'wed', 'sat', 'sun']);

/** Rewrites short forms and misspellings of date and time words to the exact word. */
export function normalizeDateWords(raw: string): string {
  const tokens = raw.split(/(\s+)/);
  const words = tokens.map((t) => t.toLowerCase().replace(/[.,!?;]+$/, ''));
  for (let i = 0; i < tokens.length; i += 2) {
    const w = words[i];
    if (!w) continue;
    const prev = i >= 2 ? words[i - 2] : '';
    const next = i + 2 < tokens.length ? words[i + 2] : '';
    let rep: string | undefined;
    if (w === 'tom') {
      // A capital "Tom" is a person; a lowercase "tom" before a time means tomorrow.
      if (tokens[i].startsWith('T') === false && (/^\d/.test(next) || /^(at|in|by)$/.test(next))) rep = /^(in)$/.test(next) ? undefined : 'tomorrow'; // "tom 5 pm", "tom at 5"
    } else if (SHORT_DAYS.has(w)) {
      if (/^(on|next|this|by|every|coming)$/.test(prev)) rep = DATE_ALIAS[w];
    } else if (DATE_ALIAS[w]) {
      rep = DATE_ALIAS[w];
    } else if (!DATE_VOCAB.includes(w)) {
      rep = closest(w, DATE_VOCAB) ?? undefined;
    }
    if (rep) tokens[i] = rep + (t0(tokens[i]).trail);
  }
  return tokens.join('').replace(/\bnext wk\b/gi, 'next week').replace(/\bday after tomorrow\b/gi, 'in 2 days').replace(/\bdat\b/gi, 'in 2 days');
}
const t0 = (t: string): { trail: string } => ({ trail: (t.match(/[.,!?;]+$/) ?? [''])[0] });

export function parseTask(raw: string): ParsedTask {
  let s = ' ' + normalizeDateWords(raw.trim()) + ' ';
  let low = s.toLowerCase();
  let due = '';
  let time = '';
  const cut = (re: RegExp) => {
    s = s.replace(re, ' ');
    low = s.toLowerCase();
  };
  let m = low.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (m) {
    let h = +m[1] % 12;
    if (m[3] === 'pm') h += 12;
    time = String(h).padStart(2, '0') + ':' + (m[2] || '00');
    cut(/\b(at\s+)?\d{1,2}(:\d{2})?\s*(am|pm)\b/i);
  }
  if (!time && (m = low.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/))) {
    time = String(+m[1]).padStart(2, '0') + ':' + m[2];
    cut(/\b(at\s+)?([01]?\d|2[0-3]):[0-5]\d\b/i);
  }
  if (/\byesterday\b/.test(low)) {
    due = addDays(-1);
    cut(/\byesterday\b/i);
  } else if (/\b(today|tonight)\b/.test(low)) {
    due = addDays(0);
    cut(/\b(today|tonight)\b/i);
  } else if (/\btomorrow\b/.test(low)) {
    due = addDays(1);
    cut(/\btomorrow\b/i);
  } else if ((m = low.match(/\bin (\d+) days?\b/))) {
    due = addDays(+m[1]);
    cut(/\bin \d+ days?\b/i);
  } else if (/\bnext week\b/.test(low)) {
    due = addDays(7);
    cut(/\bnext week\b/i);
  } else {
    const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const mm = low.match(/\b(?:on\s+|next\s+|this\s+)?(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday)\b/);
    if (mm) {
      const target = days.indexOf(mm[1]);
      let diff = (target - new Date().getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      due = addDays(diff);
      cut(new RegExp('\\b(on\\s+|next\\s+|this\\s+)?' + mm[1] + '(day|sday|nesday|rsday|urday)\\b', 'i'));
    }
  }
  if (time && !due) {
    const now = new Date();
    const [h, mi] = time.split(':').map(Number);
    due = addDays(h * 60 + mi > now.getHours() * 60 + now.getMinutes() ? 0 : 1);
  }
  let t = s.replace(/\b(at|on|by)\s*$/i, '').replace(/\s+/g, ' ').trim();
  if (!t) t = raw.trim();
  return { t: cap(t), due, time };
}

export function whenLabel(t: { due: string; time: string }): string {
  let l = '';
  if (t.due === addDays(0)) l = 'Today';
  else if (t.due === addDays(1)) l = 'Tomorrow';
  else if (t.due) {
    const d = new Date(t.due + 'T12:00');
    l = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  if (t.time) {
    const [h, m] = t.time.split(':').map(Number);
    l += (l ? ' · ' : '') + ((h % 12) || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + ' ' + (h >= 12 ? 'pm' : 'am');
  }
  return l;
}

// ---------- groceries ----------
const GROCERY_WORDS = new Set(
  (
    'milk curd paneer butter cheese ghee eggs egg yogurt cream onion tomato potato coriander chilli chillies carrot ginger garlic ' +
    'spinach lemon capsicum cabbage beans cucumber cauliflower brinjal okra beetroot radish pumpkin mint peas corn banana apple ' +
    'mango orange grapes papaya pomegranate watermelon rice atta flour dal sugar salt oil tea coffee wheat sooji masala turmeric ' +
    'pepper cumin mustard jaggery badam almonds cashew raisins dates walnut pista coconut oats bread bun biscuits chips noodles ' +
    'rusk soap detergent tissue toothpaste shampoo cleaner chicken mutton fish prawns'
  ).split(' '),
);

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5, quarter: 0.25,
};

const UNITS: Record<string, string> = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  g: 'g', gm: 'g', gram: 'g', grams: 'g',
  l: 'L', litre: 'L', litres: 'L', liter: 'L', liters: 'L',
  ml: 'ml', pack: 'pack', packs: 'pack', packet: 'pack', packets: 'pack',
  dozen: 'dozen', doz: 'dozen', dz: 'dozen', pcs: 'pcs', pc: 'pcs', piece: 'pcs', pieces: 'pcs', nos: 'pcs',
  ltr: 'L', ltrs: 'L', lt: 'L', lit: 'L', pkt: 'pack', pkts: 'pack', gms: 'g', grm: 'g', grms: 'g', kgm: 'kg',
};

const UNIT_WORDS = Object.keys(UNITS).filter((k) => k.length >= 5);
const GROCERY_LIST = Array.from(GROCERY_WORDS);

/** Fix a misspelled grocery word ("tomatto" to "tomato"); unknown words stay as typed. */
function fixGroceryWord(w: string): string {
  if (GROCERY_WORDS.has(w) || GROCERY_WORDS.has(w.replace(/(es|s)$/, ''))) return w;
  return closest(w, GROCERY_LIST) ?? w;
}

const TASK_VERBS = 'call pay book send meet email renew visit submit pick remind attend finish clean fix write plan'.split(' ');

export const isKnownGrocery = (word: string): boolean => {
  const w = word.toLowerCase();
  return GROCERY_WORDS.has(w) || GROCERY_WORDS.has(w.replace(/(es|s)$/, ''));
};

export interface ParsedGrocery {
  name: string;
  qty: number | null;
  unit: string;
}

export function parseGrocery(part: string): ParsedGrocery | null {
  let s = part.toLowerCase().trim();
  s = s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter)\b/g, (w) => String(NUMBER_WORDS[w]));
  s = s.replace(/\b(please|add|buy|get|bring|need|some|of|the|a|an)\b/g, ' ');
  let qty: number | null = null;
  let unit = '';
  const m = s.match(/(\d+(?:\.\d+)?)\s*([a-z]+)?/);
  if (m) {
    qty = +m[1];
    const u = m[2] ? (UNITS[m[2]] ?? UNITS[closest(m[2], UNIT_WORDS) ?? '']) : undefined;
    if (u) {
      unit = u;
      s = s.replace(m[0], ' ');
    } else {
      s = s.replace(m[1], ' ');
    }
  }
  const name = cap(
    s
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .map(fixGroceryWord)
      .join(' '),
  );
  return name ? { name, qty, unit } : null;
}

export const splitGroceries = (raw: string): ParsedGrocery[] =>
  raw
    .split(/,|\band\b|\n|;/i)
    .map(parseGrocery)
    .filter((x): x is ParsedGrocery => !!x);

export function isGroceryLike(raw: string): boolean {
  const skip = ['buy', 'get', 'bring', 'and', 'some', 'of', 'the', 'a', 'add'];
  const words = raw
    .toLowerCase()
    .replace(/,/g, ' ')
    .split(/\s+/)
    .filter((x) => x && !skip.includes(x) && !/^\d/.test(x) && !UNITS[x]);
  if (!words.length || words.length > 6) return false;
  if (words.some((x) => TASK_VERBS.includes(x))) return false;
  if (/\b(today|tomorrow|tonight|next week|am|pm|tom+or+ow|tmrw)\b/i.test(raw)) return false;
  return words.every(isKnownGrocery);
}

export const GROCERY_SUGGESTIONS: string[] = Array.from(GROCERY_WORDS).sort();
