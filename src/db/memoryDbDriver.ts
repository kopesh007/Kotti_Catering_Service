import type { DbMutation, DbResult, LocalDbDriver } from './dbDriver';
import type { StoreName } from './schema';

function extractRecordKey(store: StoreName, record: unknown): string {
  const obj = record as Record<string, unknown>;
  if (store === 'system_meta') return String(obj.key ?? '');
  return String(obj.id ?? '');
}

export class MemoryDbDriver implements LocalDbDriver {
  readonly driverName = 'memory' as const;
  private readonly tables = new Map<StoreName, Map<string, unknown>>();

  private getTable(store: StoreName): Map<string, unknown> {
    let table = this.tables.get(store);
    if (!table) {
      table = new Map<string, unknown>();
      this.tables.set(store, table);
    }
    return table;
  }

  async getAll<T>(store: StoreName): Promise<DbResult<T[]>> {
    return { ok: true, data: Array.from(this.getTable(store).values()) as T[] };
  }

  async getByKey<T>(store: StoreName, key: string): Promise<DbResult<T | null>> {
    const value = this.getTable(store).get(key);
    return { ok: true, data: (value as T | undefined) ?? null };
  }

  async getByIndex<T>(
    store: StoreName,
    indexName: string,
    indexValue: string
  ): Promise<DbResult<T[]>> {
    const field = indexName.replace(/^by_/, '');
    const all = Array.from(this.getTable(store).values()) as Record<string, unknown>[];
    return {
      ok: true,
      data: all.filter((item) => item[field] === indexValue) as T[],
    };
  }

  async add<T>(store: StoreName, value: T): Promise<DbResult<T>> {
    const table = this.getTable(store);
    const key = extractRecordKey(store, value);
    if (table.has(key)) return { ok: false, errorCode: 'CONFLICT' };
    table.set(key, value);
    return { ok: true, data: value };
  }

  async put<T>(store: StoreName, value: T): Promise<DbResult<T>> {
    const key = extractRecordKey(store, value);
    this.getTable(store).set(key, value);
    return { ok: true, data: value };
  }

  async putMany<T>(store: StoreName, values: T[]): Promise<DbResult<void>> {
    const table = this.getTable(store);
    for (const val of values) {
      table.set(extractRecordKey(store, val), val);
    }
    return { ok: true };
  }

  async applyBatch(mutations: DbMutation[]): Promise<DbResult<void>> {
    const batches = new Map<StoreName, Map<string, unknown>>();
    for (const mutation of mutations) {
      let changes = batches.get(mutation.store);
      if (!changes) {
        changes = new Map(this.getTable(mutation.store));
        batches.set(mutation.store, changes);
      }
      if (mutation.type === 'delete') changes.delete(mutation.key);
      else {
        const key = extractRecordKey(mutation.store, mutation.value);
        if (mutation.type === 'add' && changes.has(key)) return { ok: false, errorCode: 'CONFLICT' };
        changes.set(key, mutation.value);
      }
    }
    for (const [store, changes] of batches) this.tables.set(store, changes);
    return { ok: true };
  }

  async delete(store: StoreName, key: string): Promise<DbResult<void>> {
    this.getTable(store).delete(key);
    return { ok: true };
  }

  async clear(store: StoreName): Promise<DbResult<void>> {
    this.getTable(store).clear();
    return { ok: true };
  }

  async count(store: StoreName): Promise<DbResult<number>> {
    return { ok: true, data: this.getTable(store).size };
  }
}
