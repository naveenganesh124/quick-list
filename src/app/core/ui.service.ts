import { Injectable, signal } from '@angular/core';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastMsg {
  id: number;
  msg: string;
  action?: ToastAction;
}

export interface ConfettiPiece {
  id: number;
  x: number;
  dx: number;
  d: number;
  bg: string;
}

/** Small UI state shared across components: toast, sheets, overlays, confetti. */
@Injectable({ providedIn: 'root' })
export class UiService {
  readonly toast = signal<ToastMsg | null>(null);
  readonly settingsOpen = signal(false);
  readonly shoppingOpen = signal(false);
  readonly taskSheet = signal<string | null>(null);
  readonly grocerySheet = signal<string | null>(null);
  readonly confetti = signal<ConfettiPiece[]>([]);
  readonly pop = signal('');

  private toastTimer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  showToast(msg: string, action?: ToastAction, ms?: number): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ id: ++this.seq, msg, action });
    this.toastTimer = setTimeout(() => this.toast.set(null), ms ?? (action ? 4500 : 1800));
  }

  hideToast(): void {
    clearTimeout(this.toastTimer);
    this.toast.set(null);
  }

  popOn(id: string): void {
    this.pop.set(id);
    setTimeout(() => this.pop.set(''), 450);
  }

  burst(): void {
    const colors = ['var(--c)', 'var(--cd)', 'var(--cl)', '#F2C14E', '#8FAE8A'];
    const pieces: ConfettiPiece[] = Array.from({ length: 30 }, (_, i) => ({
      id: ++this.seq,
      x: 8 + Math.random() * 84,
      dx: Math.random() * 140 - 70,
      d: Math.random() * 0.3,
      bg: colors[i % colors.length],
    }));
    this.confetti.set(pieces);
    setTimeout(() => this.confetti.set([]), 1800);
  }
}
