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

export function parseTask(raw: string): ParsedTask {
  let s = ' ' + raw.trim() + ' ';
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
  if (/\b(today|tonight)\b/.test(low)) {
    due = addDays(0);
    cut(/\b(today|tonight)\b/i);
  } else if (/\b(tom+or+ow|tmrw|tmr)\b/.test(low)) {
    due = addDays(1);
    cut(/\b(tom+or+ow|tmrw|tmr)\b/i);
  } else if ((m = low.match(/\bin (\d+) days?\b/))) {
    due = addDays(+m[1]);
    cut(/\bin \d+ days?\b/i);
  } else if (/\bnext week\b/.test(low)) {
    due = addDays(7);
    cut(/\bnext week\b/i);
  } else {
    const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const mm = low.match(/\b(?:on\s+|next\s+)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/);
    if (mm) {
      const target = days.indexOf(mm[1]);
      let diff = (target - new Date().getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      due = addDays(diff);
      cut(new RegExp('\\b(on\\s+|next\\s+)?' + mm[1] + '[a-z]*\\b', 'i'));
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
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5,
};

const UNITS: Record<string, string> = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  g: 'g', gm: 'g', gram: 'g', grams: 'g',
  l: 'L', litre: 'L', litres: 'L', liter: 'L', liters: 'L',
  ml: 'ml', pack: 'pack', packs: 'pack', packet: 'pack', packets: 'pack',
  dozen: 'dozen', pcs: 'pcs', pc: 'pcs',
};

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
  s = s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|half)\b/g, (w) => String(NUMBER_WORDS[w]));
  s = s.replace(/\b(please|add|buy|get|bring|need|some|of|the|a|an)\b/g, ' ');
  let qty: number | null = null;
  let unit = '';
  const m = s.match(/(\d+(?:\.\d+)?)\s*([a-z]+)?/);
  if (m) {
    qty = +m[1];
    const u = m[2] ? UNITS[m[2]] : undefined;
    if (u) {
      unit = u;
      s = s.replace(m[0], ' ');
    } else {
      s = s.replace(m[1], ' ');
    }
  }
  const name = cap(s.replace(/\s+/g, ' ').trim());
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
