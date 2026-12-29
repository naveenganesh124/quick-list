import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { StateService } from '../core/state.service';
import { UiService } from '../core/ui.service';
import { Grocery } from '../core/models';
import { IconComponent } from './icon.component';
import { SwipeDirective } from './swipe.directive';

/** The plain grocery list. Used both on the Groceries tab and in Shopping mode (big = true). */
@Component({
  selector: 'app-grocery-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, SwipeDirective, NgTemplateOutlet],
  template: `
    <ng-template #row let-g>
      <div
        class="rw g"
        [class.done]="g.got"
        [class.big]="big()"
        [class.pop]="ui.pop() === g.id"
        style="--uc:var(--off)"
        appSwipe
        (swipeRight)="state.toggleGrocery(g.id)"
        (swipeLeft)="state.removeGrocery(g.id)"
        (longPress)="ui.grocerySheet.set(g.id)"
      >
        <div class="bgL"><app-icon name="check" /></div>
        <div class="bgR"><app-icon name="trash" /></div>
        <div class="sw">
          <button class="ck" [class.on]="g.got" (click)="state.toggleGrocery(g.id)" aria-label="Got it">
            @if (g.got) { <app-icon name="check" [size]="16" /> }
          </button>
          <span class="tx" (click)="state.toggleGrocery(g.id)">
            {{ g.name }}@if (g.by) { <span class="from">from {{ g.by }}</span> }
          </span>
          @if (!g.got && qty(g)) { <span class="qt">{{ qty(g) }}</span> }
        </div>
      </div>
    </ng-template>

    @if (!big() && left().length) {
      <button class="shop" (click)="ui.shoppingOpen.set(true)"><app-icon name="cart" /> Start shopping</button>
    }
    @for (g of left(); track g.id) {
      <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: g }" />
    }
    @if (bought().length) {
      <div class="sec" style="--sc:var(--off)">
        <i></i>In the cart
        @if (!big()) { <button class="btn" (click)="state.clearBought()">Clear</button> }
      </div>
      @for (g of bought(); track g.id) {
        <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: g }" />
      }
    }
    @if (!state.groceries().length) {
      <div class="empty"><b>Nothing to buy</b>Tap a chip below, type, or use the mic.</div>
    }
  `,
})
export class GroceryViewComponent {
  readonly state = inject(StateService);
  readonly ui = inject(UiService);
  readonly big = input(false);

  /** Newest first. */
  readonly left = computed(() => this.state.groceries().filter((g) => !g.got).reverse());
  readonly bought = computed(() => this.state.groceries().filter((g) => g.got));

  qty(g: Grocery): string {
    return g.qty != null ? g.qty + (g.unit ? ' ' + g.unit : '') : '';
  }
}
