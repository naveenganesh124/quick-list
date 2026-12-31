import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { StateService } from '../core/state.service';
import { UiService } from '../core/ui.service';
import { addDays, whenLabel } from '../core/parse';

const UNITS = ['kg', 'g', 'L', 'pcs', 'dozen'];

/** Bottom sheets: reschedule/delete a task, set quantity of a grocery item. */
@Component({
  selector: 'app-sheets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (task(); as t) {
      <div class="ov" animate.leave="ov-out" (click)="ui.taskSheet.set(null)" role="presentation">
        <div class="sheet" (click)="$event.stopPropagation()" role="dialog" aria-label="Task options">
          <h3>{{ t.t }}</h3>
          <p>{{ when(t) || 'No date' }}</p>
          <div class="when">
            <label>Date<input type="date" [value]="t.due" (change)="setDue(t, $any($event.target).value)" /></label>
            <label>Time<input type="time" [value]="t.time" (change)="setTime(t, $any($event.target).value)" /></label>
          </div>
          @if (t.time) { <button class="opt" (click)="setTime(t, '')">Remove time</button> }
          <button class="opt" (click)="move(t.id, 0)">Today</button>
          <button class="opt" (click)="move(t.id, 1)">Tomorrow</button>
          <button class="opt" (click)="move(t.id, 7)">Next week</button>
          <button class="opt" (click)="move(t.id, null)">No date</button>
          <button class="opt p" (click)="ui.taskSheet.set(null)">Done</button>
          <button class="opt d" (click)="del(t.id)">Delete task</button>
        </div>
      </div>
    }
    @if (grocery(); as g) {
      <div class="ov" animate.leave="ov-out" (click)="closeGrocery(g.id)" role="presentation">
        <div class="sheet" (click)="$event.stopPropagation()" role="dialog" aria-label="Quantity">
          <h3>{{ g.name }}</h3>
          <p>Quantity is optional</p>
          <div class="stp">
            <button (click)="step(g.id, -1)" aria-label="Less">−</button>
            <span>{{ g.qty != null ? g.qty + (g.unit ? ' ' + g.unit : '') : '—' }}</span>
            <button (click)="step(g.id, 1)" aria-label="More">+</button>
          </div>
          <div class="lbl">Unit</div>
          <div class="chipRow">
            @for (u of units; track u) {
              <button class="chip" [class.on]="g.unit === u" (click)="unit(g.id, u)">{{ u }}</button>
            }
          </div>
          @if (history().length) {
            <div class="lbl">You bought before</div>
            <div class="chipRow">
              @for (h of history(); track $index) {
                <button class="chip" (click)="pick(g.id, h.qty, h.unit)">{{ h.qty }}{{ h.unit ? ' ' + h.unit : '' }}</button>
              }
            </div>
          }
          <button class="opt" (click)="clear(g.id)">No quantity</button>
          <button class="opt d" (click)="remove(g.id)">Remove from list</button>
        </div>
      </div>
    }
  `,
})
export class SheetsComponent {
  readonly state = inject(StateService);
  readonly ui = inject(UiService);
  readonly units = UNITS;
  private timer?: ReturnType<typeof setTimeout>;

  readonly task = computed(() => this.state.tasks().find((t) => t.id === this.ui.taskSheet()) ?? null);
  readonly grocery = computed(() => this.state.groceries().find((g) => g.id === this.ui.grocerySheet()) ?? null);
  readonly history = computed(() => {
    const g = this.grocery();
    return g ? (this.state.qhist()[g.name.toLowerCase()] ?? []) : [];
  });

  when(t: { due: string; time: string }): string {
    return whenLabel(t);
  }

  move(id: string, offset: number | null): void {
    this.ui.taskSheet.set(null);
    this.state.moveTask(id, offset);
  }

  setDue(t: { id: string; time: string }, due: string): void {
    this.state.setWhen(t.id, due, t.time);
  }

  setTime(t: { id: string; due: string }, time: string): void {
    // A time with no date means today.
    this.state.setWhen(t.id, t.due || (time ? addDays(0) : ''), time);
  }

  del(id: string): void {
    this.ui.taskSheet.set(null);
    this.state.removeTask(id);
  }

  private stepSize(unit: string): number {
    return unit === 'g' ? 50 : unit === 'kg' || unit === 'L' ? 0.5 : 1;
  }

  step(id: string, dir: 1 | -1): void {
    const g = this.state.groceries().find((x) => x.id === id);
    if (!g) return;
    const s = this.stepSize(g.unit);
    const base = g.qty ?? 0;
    const next = Math.round((base + dir * s) * 100) / 100;
    this.state.setQty(id, next <= 0 ? null : next, next <= 0 ? '' : g.unit);
    this.later(id);
  }

  unit(id: string, unit: string): void {
    const g = this.state.groceries().find((x) => x.id === id);
    if (!g) return;
    this.state.setQty(id, g.qty ?? 1, g.unit === unit ? '' : unit);
    this.later(id);
  }

  pick(id: string, qty: number, unit: string): void {
    this.state.setQty(id, qty, unit);
    this.later(id);
  }

  clear(id: string): void {
    this.state.setQty(id, null, '');
    this.ui.grocerySheet.set(null);
  }

  remove(id: string): void {
    this.ui.grocerySheet.set(null);
    this.state.removeGrocery(id);
  }

  closeGrocery(id: string): void {
    clearTimeout(this.timer);
    this.state.rememberQty(id);
    this.ui.grocerySheet.set(null);
  }

  private later(id: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.state.rememberQty(id), 900);
  }
}
