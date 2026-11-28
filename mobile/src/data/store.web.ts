import { createMemoryStore } from './memoryStore';
import type { LocalStore } from './types';

function localStorageOrNull() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Web preview: in-memory, persisted to localStorage when available. */
export const store: LocalStore = createMemoryStore(localStorageOrNull());
