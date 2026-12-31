import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { DbService } from './db.service';
import { NotifyService } from './notify.service';
import { UiService } from './ui.service';
import { Account, AppData, Grocery, QtyHistory, Settings, Tab, Task, defaultData } from './models';
import { addDays, parseTask, splitGroceries, uid, whenLabel } from './parse';

/** The single source of truth for the app. Every change is saved to the local database. */
@Injectable({ providedIn: 'root' })
export class StateService {
  private db = inject(DbService);
  private ui = inject(UiService);
  private notify = inject(NotifyService);

  readonly ready = signal(false);
  readonly tab = signal<Tab>('tasks');
  readonly tasks = signal<Task[]>([]);
  readonly groceries = signal<Grocery[]>([]);
  readonly usage = signal<Record<string, number>>({});
  readonly qhist = signal<Record<string, QtyHistory[]>>({});
  readonly settings = signal<Settings>(defaultData().settings);
  readonly account = signal<Account>(defaultData().account);

  private saveTimer?: ReturnType<typeof setTimeout>;
  private notifyTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // Save whenever anything changes (debounced).
    effect(() => {
      this.snapshot();
      if (!this.ready()) return;
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.flush(), 300);
    });
    // Keep reminders in step with tasks.
    effect(() => {
      const tasks = this.tasks();
      const on = this.settings().reminders;
      if (!this.ready()) return;
      clearTimeout(this.notifyTimer);
      this.notifyTimer = setTimeout(() => this.notify.sync(tasks, on), 600);
    });
  }

  async init(): Promise<void> {
    try {
      await this.db.init();
    } catch (e) {
      console.error('database init failed', e);
    }
    let data: AppData | null = null;
    try {
      data = await this.db.load();
    } catch (e) {
      console.error('database load failed', e);
    }
    this.apply(data ?? defaultData());
    this.ready.set(true);
    if (!data) this.flush();
    if (Capacitor.isNativePlatform()) {
      // Save immediately when the app goes to the background.
      App.addListener('appStateChange', (s) => {
        if (!s.isActive) this.flush();
      });
    }
  }

  snapshot(): AppData {
    return {
      tab: this.tab(),
      tasks: this.tasks(),
      groceries: this.groceries(),
      usage: this.usage(),
      qhist: this.qhist(),
      settings: this.settings(),
      account: this.account(),
    };
  }

  flush(): void {
    clearTimeout(this.saveTimer);
    void this.db.save(untracked(() => this.snapshot()));
  }

  apply(d: AppData): void {
    this.tab.set(d.tab);
    this.tasks.set(d.tasks);
    this.groceries.set(d.groceries);
    this.usage.set(d.usage);
    this.qhist.set(d.qhist);
    this.settings.set(d.settings);
    this.account.set(d.account);
  }

  replaceAll(raw: Partial<AppData>): void {
    this.apply(this.db.normalize(raw));
  }

  setTab(t: Tab): void {
    this.tab.set(t);
  }

  // ---------- tasks ----------
  addTask(raw: string): void {
    const p = parseTask(raw);
    const task: Task = { id: uid(), t: p.t, due: p.due, time: p.time, done: false };
    this.tasks.update((a) => [task, ...a]);
    const when = p.due || p.time ? whenLabel(p) : '';
    this.ui.showToast('Added' + (when ? ' · ' + when : ''));
  }

  private setDone(id: string, done: boolean): void {
    this.tasks.update((a) => a.map((x) => (x.id === id ? { ...x, done } : x)));
  }

  toggleTask(id: string): void {
    const t = this.tasks().find((x) => x.id === id);
    if (!t) return;
    const done = !t.done;
    this.setDone(id, done);
    this.ui.popOn(id);
    if (done) {
      this.ui.showToast('Nice! Done ✓', { label: 'Undo', run: () => this.setDone(id, false) });
      if (!this.tasks().some((x) => !x.done)) this.ui.burst();
    }
  }

  removeTask(id: string): void {
    const list = this.tasks();
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return;
    const t = list[i];
    this.tasks.update((a) => a.filter((x) => x.id !== id));
    this.ui.showToast('Task deleted', {
      label: 'Undo',
      run: () =>
        this.tasks.update((a) => {
          const b = a.slice();
          b.splice(Math.min(i, b.length), 0, t);
          return b;
        }),
    });
  }

  editTask(id: string, text: string): void {
    const v = text.trim();
    if (!v) return;
    this.tasks.update((a) => a.map((x) => (x.id === id ? { ...x, t: v } : x)));
  }

  moveTask(id: string, offset: number | null): void {
    this.tasks.update((a) =>
      a.map((x) => (x.id === id ? { ...x, due: offset === null ? '' : addDays(offset), time: offset === null ? '' : x.time } : x)),
    );
    this.ui.showToast('Moved');
  }

  /** Set an exact date and/or time ('' clears it). */
  setWhen(id: string, due: string, time: string): void {
    this.tasks.update((a) => a.map((x) => (x.id === id ? { ...x, due, time } : x)));
  }

  clearDone(): void {
    const n = this.tasks().filter((t) => t.done).length;
    this.tasks.update((a) => a.filter((t) => !t.done));
    this.ui.showToast(n + ' cleared');
  }

  // ---------- groceries ----------
  private remember(key: string, qty: number | null, unit: string): void {
    if (qty == null) return;
    this.qhist.update((h) => {
      const list = (h[key] ?? []).filter((x) => !(x.qty === qty && x.unit === unit));
      list.unshift({ qty, unit });
      return { ...h, [key]: list.slice(0, 4) };
    });
  }

  addGroceries(raw: string, by = ''): number {
    const parts = splitGroceries(raw);
    let list = this.groceries().slice();
    const usage = { ...this.usage() };
    const hist = this.qhist();
    for (const p of parts) {
      const key = p.name.toLowerCase();
      const i = list.findIndex((g) => !g.got && g.name.toLowerCase() === key);
      if (i >= 0) {
        const ex = list[i];
        // Typed quantity adds up. A plain repeat only bumps counted items (e.g. 2 -> 3),
        // never a weight or volume (250 g stays 250 g) and never an item with no quantity.
        const measured = ['g', 'kg', 'ml', 'L'].includes(ex.unit);
        const qty =
          p.qty != null ? Math.round(((ex.qty ?? 0) + p.qty) * 100) / 100 : ex.qty == null || measured ? ex.qty : ex.qty + 1;
        list[i] = { ...ex, qty, unit: ex.unit || p.unit };
      } else {
        let qty = p.qty;
        let unit = p.unit;
        if (qty == null) {
          const last = (hist[key] ?? [])[0];
          if (last) {
            qty = last.qty;
            unit = last.unit;
          }
        }
        list = [...list, { id: uid(), name: p.name, qty, unit, got: false, by }];
      }
      this.remember(key, p.qty, p.unit);
      usage[key] = (usage[key] ?? 0) + 1;
    }
    this.groceries.set(list);
    this.usage.set(usage);
    return parts.length;
  }

  toggleGrocery(id: string): void {
    this.groceries.update((a) => a.map((g) => (g.id === id ? { ...g, got: !g.got } : g)));
    this.ui.popOn(id);
    const all = this.groceries();
    if (this.ui.shoppingOpen() && all.length && all.every((g) => g.got)) this.ui.burst();
  }

  removeGrocery(id: string): void {
    const list = this.groceries();
    const i = list.findIndex((g) => g.id === id);
    if (i < 0) return;
    const g = list[i];
    this.groceries.update((a) => a.filter((x) => x.id !== id));
    this.ui.showToast('Removed', {
      label: 'Undo',
      run: () =>
        this.groceries.update((a) => {
          const b = a.slice();
          b.splice(Math.min(i, b.length), 0, g);
          return b;
        }),
    });
  }

  setQty(id: string, qty: number | null, unit: string): void {
    this.groceries.update((a) => a.map((g) => (g.id === id ? { ...g, qty, unit } : g)));
  }

  /** Called a moment after quantity edits stop, so history is not filled with in-between values. */
  rememberQty(id: string): void {
    const g = this.groceries().find((x) => x.id === id);
    if (g) this.remember(g.name.toLowerCase(), g.qty, g.unit);
  }

  clearBought(): void {
    this.groceries.update((a) => a.filter((g) => !g.got));
  }

  // ---------- settings ----------
  updateSettings(patch: Partial<Settings>): void {
    this.settings.update((s) => ({ ...s, ...patch }));
  }

  updateAccount(patch: Partial<Account>): void {
    this.account.update((a) => ({ ...a, ...patch }));
  }
}
