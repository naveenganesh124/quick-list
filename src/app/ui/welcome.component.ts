import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Mode, THEMES, ThemeName } from '../core/models';
import { StateService } from '../core/state.service';
import { ThemeService } from '../core/theme.service';
import { IconComponent } from './icon.component';

/** First-run introduction: three short screens, ending with a theme and mode choice. */
@Component({
  selector: 'app-welcome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <div class="wel" role="dialog" aria-label="Welcome">
      <button class="skip" (click)="finish()">Skip</button>
      <div class="wtrack" [style.transform]="'translateX(' + -i() * 100 + '%)'">
        <section class="wslide" [class.on]="i() === 0">
          <div class="wart">
            <div class="wdemo">
              <div class="wtype"><span>call mom tomorrow 5 pm</span></div>
              <div class="wtag">Tomorrow · 5 pm</div>
            </div>
          </div>
          <h2>Type it like you say it</h2>
          <p>“Call mom tomorrow 5 pm” becomes a task with the right day and time. No forms, no pickers.</p>
        </section>
        <section class="wslide" [class.on]="i() === 1">
          <div class="wart">
            <div class="wmic"><app-icon name="mic" [size]="34" /></div>
            <div class="wchips"><i>+ Milk</i><i>+ Eggs</i><i>+ Bread</i><i>+ Onion</i></div>
          </div>
          <h2>Groceries in one tap</h2>
          <p>Tap your usual items, type a list, or just say it. Tick things off as you shop.</p>
        </section>
        <section class="wslide" [class.on]="i() === 2">
          <div class="wart col">
            <div class="wsw">
              @for (t of themes; track t.key) {
                <button [class.on]="state.settings().theme === t.key" [style.background]="theme.dark() ? t.dark : t.light" (click)="setTheme(t.key)" [attr.aria-label]="t.name">
                  @if (state.settings().theme === t.key) { <app-icon name="check" [size]="20" /> }
                </button>
              }
            </div>
            <div class="seg wseg">
              @for (m of modes; track m.key) {
                <button [class.on]="state.settings().mode === m.key" (click)="setMode(m.key)">{{ m.label }}</button>
              }
            </div>
          </div>
          <h2>Make it yours</h2>
          <p>Pick a colour and light or dark. You can change this any time in Settings.</p>
        </section>
      </div>
      <div class="wfoot">
        <div class="dots">
          @for (n of [0, 1, 2]; track n) { <i [class.on]="i() === n"></i> }
        </div>
        <button class="go" (click)="next()">{{ i() < 2 ? 'Next' : 'Get started' }}</button>
      </div>
    </div>
  `,
})
export class WelcomeComponent {
  readonly state = inject(StateService);
  readonly theme = inject(ThemeService);
  readonly i = signal(0);
  readonly themes = THEMES;
  readonly modes: { key: Mode; label: string }[] = [
    { key: 'light', label: 'Light' },
    { key: 'dark', label: 'Dark' },
    { key: 'auto', label: 'Auto' },
  ];

  next(): void {
    if (this.i() < 2) this.i.update((n) => n + 1);
    else this.finish();
  }

  setTheme(theme: ThemeName): void {
    this.state.updateSettings({ theme });
  }

  setMode(mode: Mode): void {
    this.state.updateSettings({ mode });
  }

  finish(): void {
    this.state.updateSettings({ welcomed: true });
  }
}
