import { Directive, ElementRef, OnDestroy, OnInit, inject, input, output } from '@angular/core';

/**
 * Row gestures: swipe right, swipe left and long-press.
 * The row must contain a `.sw` element (the part that slides) and optional `.bgL` / `.bgR` backgrounds.
 */
@Directive({ selector: '[appSwipe]' })
export class SwipeDirective implements OnInit, OnDestroy {
  readonly swipeRight = output<void>();
  readonly swipeLeft = output<void>();
  readonly longPress = output<void>();
  readonly longPressEnabled = input(true);

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private sw: HTMLElement | null = null;
  private startX = 0;
  private startY = 0;
  private dx = 0;
  private dragging = false;
  private active = false;
  private suppress = false;
  private timer?: ReturnType<typeof setTimeout>;

  private readonly onDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('input')) return;
    if (target.closest('button.ck')) return;
    this.sw = this.host.querySelector<HTMLElement>('.sw');
    if (!this.sw) return;
    this.active = true;
    this.dragging = false;
    this.dx = 0;
    this.startX = e.clientX;
    this.startY = e.clientY;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.active && !this.dragging && this.longPressEnabled()) {
        this.active = false;
        this.block(500);
        this.longPress.emit();
      }
    }, 550);
  };

  private readonly onMove = (e: PointerEvent) => {
    if (!this.active || !this.sw) return;
    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;
    if (Math.abs(dy) > 10) clearTimeout(this.timer);
    if (!this.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      this.dragging = true;
      clearTimeout(this.timer);
      this.sw.classList.add('drag');
    }
    if (this.dragging) {
      this.dx = dx;
      this.sw.style.transform = `translateX(${dx}px)`;
      const l = this.host.querySelector<HTMLElement>('.bgL');
      const r = this.host.querySelector<HTMLElement>('.bgR');
      if (l) l.style.opacity = dx > 0 ? '1' : '0';
      if (r) r.style.opacity = dx < 0 ? '1' : '0';
    }
  };

  private readonly onUp = () => {
    clearTimeout(this.timer);
    if (!this.active) return;
    this.active = false;
    const sw = this.sw;
    if (!sw || !this.dragging) return;
    this.block(80);
    sw.classList.remove('drag');
    if (this.dx > 90) {
      sw.style.transform = 'translateX(110%)';
      setTimeout(() => this.swipeRight.emit(), 120);
    } else if (this.dx < -90) {
      sw.style.transform = 'translateX(-110%)';
      setTimeout(() => this.swipeLeft.emit(), 120);
    } else {
      sw.style.transform = '';
      this.host.querySelectorAll<HTMLElement>('.bgL,.bgR').forEach((el) => (el.style.opacity = '0'));
    }
  };

  private readonly onClickCapture = (e: Event) => {
    if (this.suppress) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  private block(ms: number): void {
    this.suppress = true;
    setTimeout(() => (this.suppress = false), ms);
  }

  ngOnInit(): void {
    this.host.addEventListener('pointerdown', this.onDown);
    this.host.addEventListener('pointermove', this.onMove);
    this.host.addEventListener('pointerup', this.onUp);
    this.host.addEventListener('pointercancel', this.onUp);
    this.host.addEventListener('click', this.onClickCapture, true);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.host.removeEventListener('pointerdown', this.onDown);
    this.host.removeEventListener('pointermove', this.onMove);
    this.host.removeEventListener('pointerup', this.onUp);
    this.host.removeEventListener('pointercancel', this.onUp);
    this.host.removeEventListener('click', this.onClickCapture, true);
  }
}
