import type { StoreName } from './schema';

export type DbErrorCode =
  | 'DB_UNAVAILABLE'
  | 'CONFLICT'
  | 'DRAFT_FINALIZED'
  | 'QUOTA_EXCEEDED'
  | 'TRANSACTION_ERROR'
  | 'NOT_FOUND'
  | 'UNKNOWN_ERROR';

export interface DbResult<T> {
  ok: boolean;
  data?: T;
  errorCode?: DbErrorCode;
  errorMessage?: string;
}

/**
 * LocalDbDriver
 * -------------
 * Asynchronous relational/object-store database abstraction.
 * Stage 1 uses IndexedDB (free browser DB capable of storing binary food Blobs + orders).
 * Future cloud integration can swap in a Supabase / Firebase / REST driver behind this boundary.
 */
export type DbMutation =
  | { type: 'put' | 'add'; store: StoreName; value: unknown }
  | { type: 'delete'; store: StoreName; key: string };

export interface LocalDbDriver {
  readonly driverName: 'indexeddb' | 'memory';
  getAll<T>(store: StoreName): Promise<DbResult<T[]>>;
  getByKey<T>(store: StoreName, key: string): Promise<DbResult<T | null>>;
  getByIndex<T>(store: StoreName, indexName: string, indexValue: string): Promise<DbResult<T[]>>;
  add<T>(store: StoreName, value: T): Promise<DbResult<T>>;
  put<T>(store: StoreName, value: T): Promise<DbResult<T>>;
  applyBatch(mutations: DbMutation[]): Promise<DbResult<void>>;
  putMany<T>(store: StoreName, values: T[]): Promise<DbResult<void>>;
  delete(store: StoreName, key: string): Promise<DbResult<void>>;
  clear(store: StoreName): Promise<DbResult<void>>;
  count(store: StoreName): Promise<DbResult<number>>;
}
