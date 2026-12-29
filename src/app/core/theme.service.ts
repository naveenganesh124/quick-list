import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { StateService } from './state.service';

/** Applies the chosen theme and light/dark mode to the whole app. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private state = inject(StateService);
  private systemDark = signal(false);

  readonly dark = computed(() => {
    const m = this.state.settings().mode;
    return m === 'dark' || (m === 'auto' && this.systemDark());
  });

  constructor() {
    if (typeof matchMedia === 'function') {
      const mq = matchMedia('(prefers-color-scheme: dark)');
      this.systemDark.set(mq.matches);
      mq.addEventListener('change', (e) => this.systemDark.set(e.matches));
    }
    effect(() => {
      const root = document.documentElement;
      root.dataset['theme'] = this.state.settings().theme;
      root.dataset['mode'] = this.dark() ? 'dark' : 'light';
      this.updateStatusBar(this.dark());
    });
  }

  private updateStatusBar(dark: boolean): void {
    if (!Capacitor.isNativePlatform()) return;
    // Style.Dark = light icons (for dark backgrounds), Style.Light = dark icons.
    StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
  }
}
