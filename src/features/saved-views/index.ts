import { LocalViewStore } from './local-store';
import type { ViewStore } from './types';

export type { SavedView, ViewState, ViewStore } from './types';

/** The one place that decides where saved views are stored. */
export const viewStore: ViewStore = new LocalViewStore();
