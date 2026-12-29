import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { AppData } from './models';
import { StateService } from './state.service';

interface BackupFile {
  app: 'quick-list';
  version: 1;
  exportedAt: string;
  data: AppData;
}

/** Export / restore all data as a single JSON file, so nothing is lost if the phone changes. */
@Injectable({ providedIn: 'root' })
export class BackupService {
  private state = inject(StateService);

  private fileName(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `quick-list-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  }

  async exportBackup(): Promise<void> {
    const file: BackupFile = { app: 'quick-list', version: 1, exportedAt: new Date().toISOString(), data: this.state.snapshot() };
    const json = JSON.stringify(file, null, 2);
    const name = this.fileName();
    if (Capacitor.isNativePlatform()) {
      const saved = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: 'Quick List backup', dialogTitle: 'Save your backup', url: saved.uri });
      return;
    }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Returns a short description of what was restored; throws a readable Error if the file is wrong. */
  async restore(file: File): Promise<string> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      throw new Error('That file is not a valid backup.');
    }
    const b = parsed as Partial<BackupFile>;
    if (!b || b.app !== 'quick-list' || !b.data || !Array.isArray(b.data.tasks) || !Array.isArray(b.data.groceries)) {
      throw new Error('That file is not a Quick List backup.');
    }
    this.state.replaceAll(b.data);
    return `${b.data.tasks.length} tasks and ${b.data.groceries.length} grocery items restored`;
  }
}
