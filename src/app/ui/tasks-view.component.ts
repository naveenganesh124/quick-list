import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { StateService } from '../core/state.service';
import { UiService } from '../core/ui.service';
import { Task } from '../core/models';
import { addDays, whenLabel } from '../core/parse';
import { IconComponent } from './icon.component';
import { SwipeDirective } from './swipe.directive';

type Key = 'o' | 'r' | 'a' | 'b' | 'n' | 'd';
type Tri = [string, string, string];

// [ring colour, tag background, tag text]
const URG: Record<Key, Tri> = {
  r: ['var(--c)', 'var(--cl)', 'var(--cd)'],
  o: ['var(--cd)', 'var(--c)', 'var(--on)'],
  a: ['var(--off)', 'var(--ln)', 'var(--mut)'],
  b: ['var(--off)', 'var(--ln)', 'var(--mut)'],
  n: ['var(--off)', 'var(--ln)', 'var(--mut)'],
  d: ['var(--off)', 'var(--ln)', 'var(--mut)'],
};

interface Group {
  key: string;
  label: string;
  col: Key;
  items: Task[];
}

@Component({
  selector: 'app-tasks-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, SwipeDirective, NgTemplateOutlet],
  template: `
    <ng-template #row let-t>
      <div
        class="rw"
        [class.done]="t.done"
        [class.pop]="ui.pop() === t.id"
        [style.--uc]="colors(t)[0]"
        [style.--ul]="colors(t)[1]"
        [style.--ud]="colors(t)[2]"
        appSwipe
        (swipeRight)="state.toggleTask(t.id)"
        (swipeLeft)="state.removeTask(t.id)"
        (longPress)="ui.taskSheet.set(t.id)"
      >
        <div class="bgL"><app-icon name="check" /></div>
        <div class="bgR"><app-icon name="trash" /></div>
        <div class="sw">
          <button class="ck" [class.on]="t.done" (click)="state.toggleTask(t.id)" aria-label="Complete task">
            @if (t.done) { <app-icon name="check" [size]="16" /> }
          </button>
          @if (editing() === t.id) {
            <span class="tx">
              <input #editBox [value]="t.t" aria-label="Edit task" (blur)="finishEdit(t, editBox.value)" (keydown.enter)="editBox.blur()" (keydown.escape)="cancelEdit(editBox, t)" />
            </span>
          } @else {
            <span class="tx" (click)="startEdit(t)">{{ t.t }}</span>
          }
          @if (!t.done && label(t)) {
            <button class="tag" (click)="ui.taskSheet.set(t.id)" aria-label="Change date or time">{{ isOverdue(t) ? 'Overdue' : label(t) }}</button>
          }
        </div>
      </div>
    </ng-template>

    @for (g of groups(); track g.key) {
      <div class="sec" [style.--sc]="urg[g.col][0]">
        <i></i>{{ g.label }}<span class="n">{{ g.items.length }}</span>
      </div>
      @for (t of g.items; track t.id) {
        <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: t }" />
      }
    }
    @if (done().length) {
      <div class="sec" style="--sc:var(--off)">
        <i></i>Done<button class="btn" (click)="state.clearDone()">Clear</button>
      </div>
      @for (t of done(); track t.id) {
        <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: t }" />
      }
    }
    @if (!state.tasks().length) {
      <div class="empty"><b>Nothing to do</b>Type below, or tap the mic and say it.</div>
    }
  `,
})
export class TasksViewComponent {
  readonly state = inject(StateService);
  readonly ui = inject(UiService);
  readonly urg = URG;
  readonly editing = signal('');
  private readonly editBoxRef = viewChild<ElementRef<HTMLInputElement>>('editBox');

  readonly done = computed(() => this.state.tasks().filter((t) => t.done).slice(0, 8));

  readonly groups = computed<Group[]>(() => {
    const today = addDays(0);
    const tomorrow = addDays(1);
    const open = this.state.tasks().filter((t) => !t.done);
    const byDue = (a: Task, b: Task) => a.due.localeCompare(b.due);
    const defs: Group[] = [
      { key: 'od', label: 'Overdue', col: 'o', items: open.filter((t) => t.due && t.due < today).sort(byDue) },
      { key: 'td', label: 'Today', col: 'r', items: open.filter((t) => t.due === today) },
      { key: 'tm', label: 'Tomorrow', col: 'a', items: open.filter((t) => t.due === tomorrow) },
      { key: 'lt', label: 'Later', col: 'b', items: open.filter((t) => t.due > tomorrow).sort(byDue) },
      { key: 'ay', label: 'Anytime', col: 'n', items: open.filter((t) => !t.due) },
    ];
    return defs.filter((g) => g.items.length);
  });

  colors(t: Task): Tri {
    if (t.done) return URG.d;
    if (!t.due) return URG.n;
    const today = addDays(0);
    if (t.due < today) return URG.o;
    if (t.due === today) return URG.r;
    if (t.due === addDays(1)) return URG.a;
    return URG.b;
  }

  isOverdue(t: Task): boolean {
    return !t.done && !!t.due && t.due < addDays(0);
  }

  label(t: Task): string {
    return whenLabel(t);
  }

  startEdit(t: Task): void {
    if (t.done) return;
    this.editing.set(t.id);
    setTimeout(() => {
      const el = this.editBoxRef()?.nativeElement;
      el?.focus();
      el?.select();
    });
  }

  finishEdit(t: Task, value: string): void {
    this.state.editTask(t.id, value);
    this.editing.set('');
  }

  cancelEdit(box: HTMLInputElement, t: Task): void {
    box.value = t.t;
    box.blur();
  }
}
