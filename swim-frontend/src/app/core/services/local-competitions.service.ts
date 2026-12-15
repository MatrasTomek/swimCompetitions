import { Injectable, signal } from '@angular/core';
import { Competition } from '../models';

const STORAGE_KEY = 'swim_local_competitions';

/**
 * Start list a visitor imported before imports became admin-only and moved to the server — kept only in this
 * browser (localStorage). Legacy: still readable, nothing new is written here; only the admin may remove them.
 */
export interface LocalCompetition extends Competition {
  id: string;
  imported_at: string;
}

@Injectable({ providedIn: 'root' })
export class LocalCompetitionsService {
  private _items = signal<LocalCompetition[]>(this.load());

  readonly items = this._items.asReadonly();

  get(id: string): LocalCompetition | null {
    return this._items().find(c => c.id === id) ?? null;
  }

  remove(id: string): void {
    this.persist(this._items().filter(c => c.id !== id));
  }

  private load(): LocalCompetition[] {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  private persist(items: LocalCompetition[]): void {
    this._items.set(items);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Storage full or unavailable — keep the in-memory copy for this page view.
    }
  }
}
