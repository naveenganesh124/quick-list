export type Tab = 'tasks' | 'groceries';
export type Mode = 'light' | 'dark' | 'auto';
export type ThemeName = 'blue' | 'green' | 'teal' | 'char';

export interface Task {
  id: string;
  t: string;
  due: string; // YYYY-MM-DD or ''
  time: string; // HH:MM or ''
  done: boolean;
}

export interface Grocery {
  id: string;
  name: string;
  qty: number | null;
  unit: string;
  got: boolean;
  by: string;
}

export interface QtyHistory {
  qty: number;
  unit: string;
}

export interface Settings {
  mode: Mode;
  theme: ThemeName;
  reminders: boolean;
  welcomed: boolean;
}

export interface Account {
  email: string;
  mobile: string;
}

export interface AppData {
  tab: Tab;
  tasks: Task[];
  groceries: Grocery[];
  usage: Record<string, number>;
  qhist: Record<string, QtyHistory[]>;
  settings: Settings;
  account: Account;
}

export const THEMES: { key: ThemeName; name: string; light: string; dark: string }[] = [
  { key: 'blue', name: 'Sky blue', light: '#3F7FD9', dark: '#6FA3F0' },
  { key: 'green', name: 'Fresh green', light: '#2F9E6E', dark: '#5CC796' },
  { key: 'teal', name: 'Calm teal', light: '#1E9AA3', dark: '#56C4CC' },
  { key: 'char', name: 'Charcoal', light: '#34363D', dark: '#E6E7EB' },
];

export function defaultData(): AppData {
  return {
    tab: 'tasks',
    tasks: [],
    groceries: [],
    usage: { milk: 9, eggs: 7, rice: 6, onion: 6, tomato: 5, bread: 4, banana: 3, curd: 3 },
    qhist: {},
    settings: { mode: 'auto', theme: 'blue', reminders: true, welcomed: false },
    account: { email: '', mobile: '' },
  };
}
