import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { StateService } from '../core/state.service';
import { UiService } from '../core/ui.service';
import { GroceryViewComponent } from './grocery-view.component';
import { IconComponent } from './icon.component';

/** Full-screen shopping mode: big rows, a progress bar, and a finish card. */
@Component({
  selector: 'app-shopping',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GroceryViewComponent, IconComponent],
  template: `
    <div class="shp" role="dialog" aria-label="Shopping mode">
      <div class="top">
        <div>
          <h1>Shopping</h1>
          <p>{{ got() }} of {{ total() }} in the cart</p>
        </div>
        <button class="cls" (click)="close()" aria-label="Close"><app-icon name="x" [size]="18" /></button>
      </div>
      <div class="prog"><div [style.width.%]="pct()"></div></div>
      <main>
        @if (total() && got() === total()) {
          <div class="win">
            <b>All done 🎉</b>
            Everything is in the cart.
            <div>
              <button class="btn" (click)="finish()">Finish &amp; clear</button>
              <button class="btn" (click)="close()">Keep list</button>
            </div>
          </div>
        }
        <app-grocery-view [big]="true" />
      </main>
    </div>
  `,
})
export class ShoppingComponent {
  private state = inject(StateService);
  private ui = inject(UiService);

  readonly total = computed(() => this.state.groceries().length);
  readonly got = computed(() => this.state.groceries().filter((g) => g.got).length);
  readonly pct = computed(() => (this.total() ? Math.round((this.got() / this.total()) * 100) : 0));

  close(): void {
    this.ui.shoppingOpen.set(false);
  }

  finish(): void {
    this.state.clearBought();
    this.close();
  }
}
