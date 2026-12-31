import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StateService } from './core/state.service';
import { ThemeService } from './core/theme.service';
import { UiService } from './core/ui.service';
import { VoiceService } from './core/voice.service';
import { GROCERY_SUGGESTIONS, cap, isGroceryLike, parseTask, whenLabel } from './core/parse';
import { GroceryViewComponent } from './ui/grocery-view.component';
import { IconComponent } from './ui/icon.component';
import { SettingsComponent } from './ui/settings.component';
import { SheetsComponent } from './ui/sheets.component';
import { ShoppingComponent } from './ui/shopping.component';
import { TasksViewComponent } from './ui/tasks-view.component';
import { WelcomeComponent } from './ui/welcome.component';

const RING = 2 * Math.PI * 26;

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GroceryViewComponent, TasksViewComponent, SettingsComponent, ShoppingComponent, SheetsComponent, IconComponent, WelcomeComponent],
  template: `
    <div class="app">
      <header>
        <div class="hrow">
          @if (isGroceries()) {
            <div class="ringw">
              <svg width="66" height="66" viewBox="0 0 66 66" role="img" [attr.aria-label]="ringLabel() + ' bought'">
                <circle cx="33" cy="33" r="26" fill="none" stroke="var(--ln)" stroke-width="7" />
                <circle cx="33" cy="33" r="26" fill="none" stroke="var(--c)" stroke-width="7" stroke-linecap="round" [attr.stroke-opacity]="counts().got ? 1 : 0" [attr.stroke-dasharray]="dash()" transform="rotate(-90 33 33)" style="transition: stroke-dasharray 0.5s" />
                <text x="33" y="38" text-anchor="middle" fill="var(--ink)" font-size="15" font-weight="700" font-family="inherit">{{ ringLabel() }}</text>
              </svg>
            </div>
          }
          @for (k of [head().title]; track k) {
            <div class="ht">
              <h1>{{ k }}</h1>
              <p class="sub">{{ head().sub }}</p>
            </div>
          }
          <button class="ava" (click)="ui.settingsOpen.set(true)" aria-label="Settings"><app-icon name="gear" [size]="20" /></button>
        </div>
        @if (!isGroceries()) {
          <div class="pbar"><div [style.width.%]="head().pct"></div></div>
        }
      </header>

      <main [style.--vx]="dir()">
        @if (isGroceries()) { <app-grocery-view /> } @else { <app-tasks-view /> }
      </main>

      <div class="dock">
        @if (note(); as n) {
          <div class="note">
            <b>“{{ n }}”</b> sounds like groceries.
            <div class="acts">
              <button class="btn p" (click)="noteToGroceries(n)">Add to Groceries</button>
              <button class="btn" (click)="noteToTask(n)">Keep as task</button>
            </div>
          </div>
        } @else if (preview()) {
          <div class="pv">📅 {{ preview() }}</div>
        } @else if (isGroceries() && chips().length) {
          <div class="chips">
            @for (c of chips(); track c.n) {
              <button class="chip" (click)="chip(c)">+ {{ cap(c.n) }}</button>
            }
          </div>
        }
        <div class="bar">
          <input
            #box
            [value]="text()"
            (input)="onInput($event)"
            (keydown.enter)="submit()"
            [placeholder]="isGroceries() ? 'Add items… “milk, 2 kg rice, bread”' : 'New task… “call mom tomorrow 5 pm”'"
            enterkeyhint="send"
            autocomplete="off"
            autocapitalize="sentences"
            [attr.aria-label]="isGroceries() ? 'Add grocery items' : 'Add a task'"
          />
          <button class="act" (click)="act()" [attr.aria-label]="text().trim() ? 'Add' : 'Speak'">
            @for (n of [actIcon()]; track n) { <app-icon [name]="n" [size]="22" /> }
          </button>
        </div>
        <nav class="tabs">
          <button class="tab" [class.on]="!isGroceries()" (click)="setTab('tasks')">
            <app-icon name="tasks" />Tasks @if (openTasks()) { <em>{{ openTasks() }}</em> }
          </button>
          <button class="tab" [class.on]="isGroceries()" (click)="setTab('groceries')">
            <app-icon name="cart" />Groceries @if (toBuy()) { <em>{{ toBuy() }}</em> }
          </button>
        </nav>
      </div>

      @if (ui.toast(); as t) {
        <div class="toast" animate.leave="toast-out" role="status">
          <span>{{ t.msg }}</span>
          @if (t.action; as a) { <button (click)="runToast(a.run)">{{ a.label }}</button> }
        </div>
      }
      @if (listening()) {
        <div class="ov listen" animate.leave="ov-out" role="status" (click)="stopListening()">
          <div class="lcard" (click)="$event.stopPropagation()">
            <div class="pulse"><app-icon name="mic" [size]="34" /></div>
            <div class="lhint">{{ heard() ? 'Hearing you' : 'Listening… speak now' }}</div>
            <div class="ltext">{{ heard() || (isGroceries() ? 'e.g. milk, 2 kg onion and bread' : 'e.g. call mom tomorrow 5 pm') }}</div>
            <div class="lbtns">
              <button class="btn ghost" (click)="cancelListening()">Cancel</button>
              <button class="btn" (click)="stopListening()">Use this</button>
            </div>
          </div>
        </div>
      }
      @if (ui.shoppingOpen()) { <app-shopping /> }
      @if (state.ready() && !state.settings().welcomed) { <app-welcome /> }
      @if (ui.settingsOpen()) { <app-settings /> }
      <app-sheets />
      @for (p of ui.confetti(); track p.id) {
        <i class="cf" [style.left.%]="p.x" [style.background]="p.bg" [style.animation-delay.s]="p.d" [style.--dx]="p.dx + 'px'"></i>
      }
    </div>
  `,
})
export class AppComponent implements OnInit {
  readonly state = inject(StateService);
  readonly ui = inject(UiService);
  private voice = inject(VoiceService);
  private theme = inject(ThemeService); // starts applying the theme
  readonly cap = cap;

  readonly text = signal('');
  readonly note = signal<string | null>(null);
  readonly listening = signal(false);
  readonly heard = signal('');
  readonly dir = signal('28px');
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  readonly actIcon = computed<'enter' | 'mic'>(() => (this.text().trim() ? 'enter' : 'mic'));

  readonly isGroceries = computed(() => this.state.tab() === 'groceries');
  readonly openTasks = computed(() => this.state.tasks().filter((t) => !t.done).length);
  readonly toBuy = computed(() => this.state.groceries().filter((g) => !g.got).length);

  readonly counts = computed(() => {
    const g = this.state.groceries();
    return { tot: g.length, got: g.filter((x) => x.got).length };
  });
  readonly ringLabel = computed(() => `${this.counts().got}/${this.counts().tot}`);
  readonly dash = computed(() => {
    const { tot, got } = this.counts();
    const p = tot ? got / tot : 0;
    return `${RING * p} ${RING}`;
  });

  readonly head = computed(() => {
    if (!this.isGroceries()) {
      const all = this.state.tasks();
      const open = all.filter((t) => !t.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
      const done = all.length - open.length;
      return {
        title: open.length ? `${open.length} ${open.length === 1 ? 'task' : 'tasks'} left` : 'All clear 🎉',
        sub: open.length ? 'Next: ' + open[0].t + (open[0].due ? ' · ' + whenLabel(open[0]) : '') : 'Enjoy your day',
        pct: all.length ? Math.round((done / all.length) * 100) : 0,
      };
    }
    const { tot, got } = this.counts();
    const left = tot - got;
    return {
      title: left ? `${left} to buy` : tot ? 'All bought 🎉' : 'Groceries',
      sub: left ? `${got} bought so far` : tot ? 'Nice shopping!' : 'Tap a chip to start',
      pct: 0,
    };
  });

  readonly preview = computed(() => {
    const v = this.text().trim();
    if (this.isGroceries() || !v) return '';
    const p = parseTask(v);
    return p.due || p.time ? whenLabel(p) : '';
  });

  readonly chips = computed<{ n: string; f: boolean }[]>(() => {
    const v = this.text().trim().toLowerCase();
    if (v && !v.includes(',')) {
      const last = v.split(/\s+/).pop() ?? '';
      return GROCERY_SUGGESTIONS.filter((k) => k.startsWith(last) && k !== last)
        .slice(0, 8)
        .map((n) => ({ n, f: true }));
    }
    const onList = new Set(this.state.groceries().filter((g) => !g.got).map((g) => g.name.toLowerCase()));
    const usage = this.state.usage();
    return Object.keys(usage)
      .filter((k) => !onList.has(k))
      .sort((a, b) => usage[b] - usage[a])
      .slice(0, 10)
      .map((n) => ({ n, f: false }));
  });

  async ngOnInit(): Promise<void> {
    await this.state.init();
    if (Capacitor.isNativePlatform()) {
      void App.addListener('backButton', () => this.onBack());
    }
    this.watchKeyboard();
  }

  /** Keeps the input bar above the on-screen keyboard, whichever way Android resizes the page. */
  private watchKeyboard(): void {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const fit = (): void => {
      root.style.setProperty('--vh', vv.height + 'px');
      root.classList.toggle('kb', window.innerHeight - vv.height > 120);
      if (vv.offsetTop) window.scrollTo(0, 0);
    };
    vv.addEventListener('resize', fit);
    window.addEventListener('resize', fit);
    fit();
  }

  private onBack(): void {
    if (this.listening()) this.cancelListening();
    else if (this.ui.taskSheet()) this.ui.taskSheet.set(null);
    else if (this.ui.grocerySheet()) this.ui.grocerySheet.set(null);
    else if (this.ui.settingsOpen()) this.ui.settingsOpen.set(false);
    else if (this.ui.shoppingOpen()) this.ui.shoppingOpen.set(false);
    else void App.minimizeApp();
  }

  onInput(e: Event): void {
    this.text.set((e.target as HTMLInputElement).value);
    this.note.set(null);
  }

  setTab(t: 'tasks' | 'groceries'): void {
    if (this.state.tab() === t) return;
    this.dir.set(t === 'groceries' ? '28px' : '-28px');
    this.ui.hideToast();
    this.state.setTab(t);
    this.text.set('');
    this.note.set(null);
  }

  act(): void {
    if (this.text().trim()) this.submit();
    else void this.speak();
  }

  submit(raw?: string): void {
    const v = (raw ?? this.text()).trim();
    if (!v) return;
    if (this.isGroceries()) {
      const n = this.state.addGroceries(v);
      this.ui.showToast(n > 1 ? `${n} items added` : 'Added');
    } else if (isGroceryLike(v)) {
      this.text.set(v);
      this.note.set(v);
      return;
    } else {
      this.state.addTask(v);
    }
    this.text.set('');
    this.note.set(null);
  }

  noteToGroceries(raw: string): void {
    const n = this.state.addGroceries(raw);
    this.text.set('');
    this.note.set(null);
    this.ui.showToast(`${n} ${n > 1 ? 'items' : 'item'} → Groceries`, { label: 'View', run: () => this.setTab('groceries') });
  }

  noteToTask(raw: string): void {
    this.state.addTask(raw);
    this.text.set('');
    this.note.set(null);
  }

  chip(c: { n: string; f: boolean }): void {
    if (c.f) {
      const words = this.text().trim().split(/\s+/);
      words[words.length - 1] = c.n;
      this.submit(words.join(' '));
    } else {
      this.state.addGroceries(c.n);
      this.ui.showToast('Added ' + cap(c.n));
    }
  }

  async speak(): Promise<void> {
    this.heard.set('');
    this.listening.set(true);
    try {
      const result = await this.voice.listen(this.isGroceries() ? 'Say what to buy' : 'Say your task', (t) => {
        if (this.listening()) this.heard.set(t);
      });
      if (!this.listening()) return;
      this.listening.set(false);
      if (result?.trim()) {
        // Put the words in the box so they can be checked or fixed, then sent by hand.
        this.text.set(result.trim());
        this.note.set(null);
        setTimeout(() => {
          const el = this.box()?.nativeElement;
          if (!el) return;
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }, 60);
      } else this.ui.showToast("Didn't catch that");
    } catch (e) {
      this.listening.set(false);
      this.ui.showToast(e instanceof Error ? e.message : 'Voice input failed', undefined, 3000);
    }
  }

  /** Done: stop listening and use what was heard. */
  stopListening(): void {
    this.voice.stopNow();
  }

  /** Cancel: stop listening and throw away what was heard. */
  cancelListening(): void {
    this.listening.set(false);
    this.heard.set('');
    this.voice.stopNow();
  }

  runToast(fn: () => void): void {
    fn();
    this.ui.hideToast();
  }
}
