// A saved view: which layers are on, which country is selected and where the camera is.
export interface ViewState {
  layers: string[];
  country: string | null;
  pov: { lat: number; lng: number; altitude: number };
  /** Year on the time slider; null or missing means the latest data. */
  year?: number | null;
  /** Sidebar tab: 'layers' (default), 'progress' or 'planet'. */
  view?: 'layers' | 'progress' | 'planet';
  /** Compare mode: the second country. */
  compare?: string | null;
}

export interface SavedView {
  id: string;
  name: string;
  state: ViewState;
  createdAt: string;
}

/**
 * Where saved views live. Phase 1 uses the browser's own storage (this device only).
 * Later this can point at a database (for example a table in an existing Supabase project)
 * by writing another class with the same three methods. Nothing else in the app needs to change.
 */
export interface ViewStore {
  readonly kind: string;
  list(): Promise<SavedView[]>;
  save(name: string, state: ViewState): Promise<SavedView>;
  remove(id: string): Promise<void>;
}
