import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import { AppData, defaultData } from './models';

const LS_KEY = 'quicklist_data_v1';
const DB_NAME = 'quicklist';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS tasks(
  id TEXT PRIMARY KEY,
  t TEXT NOT NULL,
  due TEXT,
  time TEXT,
  done INTEGER DEFAULT 0,
  pos INTEGER
);
CREATE TABLE IF NOT EXISTS groceries(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  qty REAL,
  unit TEXT,
  got INTEGER DEFAULT 0,
  by_who TEXT,
  pos INTEGER
);
CREATE TABLE IF NOT EXISTS meta(
  k TEXT PRIMARY KEY,
  v TEXT
);
`;

/**
 * Local storage. On the phone it is a real SQLite database (tables: tasks, groceries, meta).
 * In a desktop browser (used only for testing) it falls back to localStorage.
 */
@Injectable({ providedIn: 'root' })
export class DbService {
  private db?: SQLiteDBConnection;
  private queue: Promise<void> = Promise.resolve();

  async init(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    const sqlite = new SQLiteConnection(CapacitorSQLite);
    const consistent = (await sqlite.checkConnectionsConsistency()).result;
    const exists = (await sqlite.isConnection(DB_NAME, false)).result;
    this.db =
      consistent && exists
        ? await sqlite.retrieveConnection(DB_NAME, false)
        : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
    await this.db.open();
    await this.db.execute(SCHEMA);
  }

  async load(): Promise<AppData | null> {
    if (!this.db) {
      try {
        const raw = localStorage.getItem(LS_KEY);
        return raw ? this.normalize(JSON.parse(raw)) : null;
      } catch {
        return null;
      }
    }
    const meta: Record<string, string> = {};
    for (const r of (await this.db.query('SELECT k, v FROM meta;')).values ?? []) meta[r['k']] = r['v'];
    if (!meta['init']) return null;
    const tasks = (await this.db.query('SELECT * FROM tasks ORDER BY pos;')).values ?? [];
    const groceries = (await this.db.query('SELECT * FROM groceries ORDER BY pos;')).values ?? [];
    return this.normalize({
      tab: meta['tab'] === 'groceries' ? 'groceries' : 'tasks',
      tasks: tasks.map((r) => ({ id: r['id'], t: r['t'], due: r['due'] ?? '', time: r['time'] ?? '', done: !!r['done'] })),
      groceries: groceries.map((r) => ({
        id: r['id'],
        name: r['name'],
        qty: r['qty'] ?? null,
        unit: r['unit'] ?? '',
        got: !!r['got'],
        by: r['by_who'] ?? '',
      })),
      usage: JSON.parse(meta['usage'] || '{}'),
      qhist: JSON.parse(meta['qhist'] || '{}'),
      settings: JSON.parse(meta['settings'] || '{}'),
      account: JSON.parse(meta['account'] || '{}'),
    });
  }

  /** Saves are queued so two writes never overlap. */
  save(d: AppData): Promise<void> {
    this.queue = this.queue.then(() => this.write(d)).catch((e) => console.error('save failed', e));
    return this.queue;
  }

  private async write(d: AppData): Promise<void> {
    if (!this.db) {
      localStorage.setItem(LS_KEY, JSON.stringify(d));
      return;
    }
    const set: { statement: string; values: unknown[] }[] = [{ statement: 'DELETE FROM tasks;', values: [] }];
    d.tasks.forEach((t, i) =>
      set.push({
        statement: 'INSERT INTO tasks(id, t, due, time, done, pos) VALUES (?, ?, ?, ?, ?, ?);',
        values: [t.id, t.t, t.due, t.time, t.done ? 1 : 0, i],
      }),
    );
    set.push({ statement: 'DELETE FROM groceries;', values: [] });
    d.groceries.forEach((g, i) =>
      set.push({
        statement: 'INSERT INTO groceries(id, name, qty, unit, got, by_who, pos) VALUES (?, ?, ?, ?, ?, ?, ?);',
        values: [g.id, g.name, g.qty, g.unit, g.got ? 1 : 0, g.by, i],
      }),
    );
    const meta: Record<string, unknown> = {
      init: '1',
      tab: d.tab,
      usage: JSON.stringify(d.usage),
      qhist: JSON.stringify(d.qhist),
      settings: JSON.stringify(d.settings),
      account: JSON.stringify(d.account),
    };
    for (const k of Object.keys(meta)) {
      set.push({ statement: 'INSERT OR REPLACE INTO meta(k, v) VALUES (?, ?);', values: [k, meta[k]] });
    }
    await this.db.executeSet(set, true);
  }

  /** Fill any missing pieces so older or partial data never breaks the app. */
  normalize(raw: Partial<AppData>): AppData {
    const d = defaultData();
    return {
      tab: raw.tab === 'groceries' ? 'groceries' : 'tasks',
      tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
      groceries: Array.isArray(raw.groceries) ? raw.groceries : [],
      usage: raw.usage && typeof raw.usage === 'object' ? raw.usage : d.usage,
      qhist: raw.qhist && typeof raw.qhist === 'object' ? raw.qhist : {},
      settings: { ...d.settings, ...(raw.settings ?? {}) },
      account: { ...d.account, ...(raw.account ?? {}) },
    };
  }
}
