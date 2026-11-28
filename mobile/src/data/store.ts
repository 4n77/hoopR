import { createSqliteStore } from './sqliteStore';
import type { LocalStore } from './types';

/** Native: SQLite on device. (store.web.ts is used on web.) */
export const store: LocalStore = createSqliteStore();
