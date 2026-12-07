import type { SavedView, ViewState, ViewStore } from './types';

const KEY = 'myworld.savedViews.v1';

/** Saved views in localStorage: free, instant, private to this browser on this device. */
export class LocalViewStore implements ViewStore {
  readonly kind = 'this device';

  private read(): SavedView[] {
    try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedView[]; }
    catch { return []; }
  }

  private write(views: SavedView[]) {
    localStorage.setItem(KEY, JSON.stringify(views));
  }

  async list() {
    return this.read().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async save(name: string, state: ViewState) {
    const view: SavedView = {
      id: crypto.randomUUID?.() ?? String(Date.now()),
      name: name.trim().slice(0, 80) || 'Untitled view',
      state,
      createdAt: new Date().toISOString(),
    };
    this.write([...this.read(), view]);
    return view;
  }

  async remove(id: string) {
    this.write(this.read().filter((v) => v.id !== id));
  }
}
