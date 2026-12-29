import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Task } from './models';

const hashId = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 2147483000;
};

/** Task reminders: a local notification at the task's time. Works offline. */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private asked = false;

  async sync(tasks: Task[], enabled: boolean): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length) {
        await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
      }
      if (!enabled) return;
      const now = Date.now();
      const items = tasks
        .filter((t) => !t.done && t.due && t.time)
        .map((t) => ({ t, at: new Date(`${t.due}T${t.time}:00`) }))
        .filter((x) => x.at.getTime() > now);
      if (!items.length) return;
      if (!(await this.permission())) return;
      await LocalNotifications.schedule({
        notifications: items.map(({ t, at }) => ({
          id: hashId(t.id),
          title: 'Task reminder',
          body: t.t,
          schedule: { at, allowWhileIdle: true },
        })),
      });
    } catch (e) {
      console.error('reminder sync failed', e);
    }
  }

  private async permission(): Promise<boolean> {
    const cur = await LocalNotifications.checkPermissions();
    if (cur.display === 'granted') return true;
    if (this.asked && cur.display === 'denied') return false;
    this.asked = true;
    const res = await LocalNotifications.requestPermissions();
    return res.display === 'granted';
  }
}
