import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { BackupService } from '../core/backup.service';
import { Mode, THEMES, ThemeName } from '../core/models';
import { StateService } from '../core/state.service';
import { ThemeService } from '../core/theme.service';
import { UiService } from '../core/ui.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <div class="set" role="dialog" aria-label="Settings">
      <div class="sh-top">
        <button class="back" (click)="ui.settingsOpen.set(false)"><app-icon name="chev" [size]="26" /> Settings</button>
      </div>
      <main>
        <div class="grp">Appearance</div>
        <div class="card">
          <p class="k">Mode</p>
          <div class="seg">
            @for (m of modes; track m.key) {
              <button [class.on]="state.settings().mode === m.key" (click)="setMode(m.key)">{{ m.label }}</button>
            }
          </div>
          <p class="k gap">Theme</p>
          <div class="tgrid">
            @for (t of themes; track t.key) {
              <button class="tc" [class.on]="state.settings().theme === t.key" (click)="setTheme(t.key)">
                <span class="swt" [style.background]="theme.dark() ? t.dark : t.light"></span>
                {{ t.name }}
                @if (state.settings().theme === t.key) { <span class="tk"><app-icon name="check" [size]="16" /></span> }
              </button>
            }
          </div>
        </div>

        <div class="grp">Reminders</div>
        <div class="card">
          <div class="row2">
            <div>Task reminders<small>A notification at the time you set on a task</small></div>
            <button class="sw-toggle" [class.on]="state.settings().reminders" role="switch" [attr.aria-checked]="state.settings().reminders" aria-label="Task reminders" (click)="toggleReminders()"></button>
          </div>
        </div>

        <div class="grp">Account</div>
        <div class="card">
          <p class="k">Email</p>
          <input class="field" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" [value]="state.account().email" (input)="email($event)" />
          <p class="k gap">Mobile number</p>
          <input class="field" type="tel" inputmode="tel" autocomplete="tel" placeholder="+91 98765 43210" [value]="state.account().mobile" (input)="mobile($event)" />
          <p class="hint">Saved on this phone only. Sign-in and sync come later.</p>
        </div>

        <div class="grp">Backup</div>
        <div class="card">
          <div class="btnrow">
            <button class="btn p" (click)="exportBackup()">Back up</button>
            <button class="btn" (click)="fileInput.click()">Restore</button>
          </div>
          <input #fileInput class="sr-only" type="file" accept="application/json,.json" tabindex="-1" aria-label="Choose a backup file" (change)="restore($event)" />
          <p class="hint">Your list lives only on this phone. Back up now and then and save the file to Drive or WhatsApp, so a new phone or a reinstall does not lose it.</p>
        </div>

        <div class="grp">About</div>
        <div class="card">
          <div class="row2"><span>Quick List</span><span class="sub">Version 1.0</span></div>
          <button class="btn linkbtn" (click)="replay()">Show the welcome screens again</button>
        </div>
      </main>
    </div>
  `,
})
export class SettingsComponent {
  readonly state = inject(StateService);
  readonly ui = inject(UiService);
  readonly theme = inject(ThemeService);
  private backup = inject(BackupService);

  readonly themes = THEMES;
  readonly modes: { key: Mode; label: string }[] = [
    { key: 'light', label: 'Light' },
    { key: 'dark', label: 'Dark' },
    { key: 'auto', label: 'Auto' },
  ];

  replay(): void {
    this.ui.settingsOpen.set(false);
    this.state.updateSettings({ welcomed: false });
  }

  setMode(mode: Mode): void {
    this.state.updateSettings({ mode });
  }

  setTheme(theme: ThemeName): void {
    this.state.updateSettings({ theme });
  }

  toggleReminders(): void {
    this.state.updateSettings({ reminders: !this.state.settings().reminders });
  }

  email(e: Event): void {
    this.state.updateAccount({ email: (e.target as HTMLInputElement).value.trim() });
  }

  mobile(e: Event): void {
    this.state.updateAccount({ mobile: (e.target as HTMLInputElement).value.trim() });
  }

  async exportBackup(): Promise<void> {
    try {
      await this.backup.exportBackup();
    } catch (e) {
      if (!String(e).toLowerCase().includes('cancel')) this.ui.showToast('Could not create the backup');
    }
  }

  async restore(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      this.ui.showToast(await this.backup.restore(file), undefined, 3000);
    } catch (err) {
      this.ui.showToast(err instanceof Error ? err.message : 'Could not restore that file', undefined, 3000);
    }
  }
}
