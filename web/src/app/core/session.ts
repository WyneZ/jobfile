import { Injectable, computed, signal } from '@angular/core';
import type { Session } from './models';

const KEY = 'jobfile.session';

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly value = signal<Session | null>(read());
  readonly user = computed(() => this.value()?.user ?? null);
  readonly token = computed(() => this.value()?.token ?? null);
  readonly readOnly = computed(() => this.user()?.demo ?? false);

  start(session: Session) {
    this.value.set(session);
    try { localStorage.setItem(KEY, JSON.stringify(session)); } catch { /* private mode: lasts until the tab closes */ }
  }

  end() {
    this.value.set(null);
    try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
  }
}

function read(): Session | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
}
