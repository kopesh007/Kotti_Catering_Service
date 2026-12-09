import type { DbMutation, DbErrorCode, DbResult, LocalDbDriver } from './dbDriver';
import { applySchemaUpgrade, DB_NAME, DB_VERSION, type StoreName } from './schema.ts';

function mapDbError(error: unknown): { errorCode: DbErrorCode; errorMessage: string } {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'ConstraintError') return {
    errorCode: 'CONFLICT',
    errorMessage: 'தகவல் ஏற்கனவே மாறியுள்ளது. மீண்டும் முயற்சி செய்யுங்கள்.',
  };
  if (name === 'QuotaExceededError') {
    return {
      errorCode: 'QUOTA_EXCEEDED',
      errorMessage: 'சாதனத் தரவுத்தள இடம் நிரம்பிவிட்டது. பழைய தகவல்களை நீக்கிவிட்டு மீண்டும் முயற்சிக்கவும்.',
    };
  }
  return {
    errorCode: 'TRANSACTION_ERROR',
    errorMessage: 'உள்ளூர் தரவுத்தளச் செயல்பாட்டில் பிழை ஏற்பட்டது.',
  };
}

export class IndexedDbDriver implements LocalDbDriver {
  readonly driverName = 'indexeddb' as const;
  private dbPromise: Promise<IDBDatabase> | null = null;

  static isSupported(): boolean {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    const pending = new Promise<IDBDatabase>((resolve, reject) => {
      if (!IndexedDbDriver.isSupported()) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        applySchemaUpgrade(request.result);
      };

      let abandoned = false;
      request.onblocked = () => {
        abandoned = true;
        reject(new Error('Database upgrade is blocked by another window.'));
      };

      request.onsuccess = () => {
        if (abandoned) {
          request.result.close();
          return;
        }
        request.result.onversionchange = () => {
          request.result.close();
          this.dbPromise = null;
        };
        resolve(request.result);
      };

      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error ?? new Error('Failed to open IndexedDB'));
      };
    }).catch((error: unknown) => {
      this.dbPromise = null;
      throw error;
    });

    this.dbPromise = pending;
    return pending;
  }

  private runRequest<T>(
    storeName: StoreName,
    mode: IDBTransactionMode,
    executor: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<DbResult<T>> {
    return this.openDb()
      .then(
        (db) =>
          new Promise<DbResult<T>>((resolve) => {
            try {
              const tx = db.transaction(storeName, mode);
              const store = tx.objectStore(storeName);
              const req = executor(store);

              tx.oncomplete = () => resolve({ ok: true, data: req.result });
              tx.onabort = () => resolve({ ok: false, ...mapDbError(req.error ?? tx.error) });
            } catch (error) {
              resolve({ ok: false, ...mapDbError(error) });
            }
          })
      )
      .catch(() => ({
        ok: false,
        errorCode: 'DB_UNAVAILABLE',
        errorMessage: 'உலாவியின் உள்ளூர் தரவுத்தளம் (IndexedDB) கிடைக்கவில்லை.',
      }));
  }

  async getAll<T>(store: StoreName): Promise<DbResult<T[]>> {
    return this.runRequest<T[]>(store, 'readonly', (os) => os.getAll());
  }

  async getByKey<T>(store: StoreName, key: string): Promise<DbResult<T | null>> {
    const res = await this.runRequest<T | undefined>(store, 'readonly', (os) => os.get(key));
    if (!res.ok) return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    return { ok: true, data: res.data ?? null };
  }

  async getByIndex<T>(
    store: StoreName,
    indexName: string,
    indexValue: string
  ): Promise<DbResult<T[]>> {
    return this.runRequest<T[]>(store, 'readonly', (os) => os.index(indexName).getAll(indexValue));
  }

  async add<T>(store: StoreName, value: T): Promise<DbResult<T>> {
    const result = await this.runRequest<IDBValidKey>(store, 'readwrite', (objectStore) => objectStore.add(value));
    if (!result.ok) return { ok: false, errorCode: result.errorCode, errorMessage: result.errorMessage };
    return { ok: true, data: value };
  }

  async put<T>(store: StoreName, value: T): Promise<DbResult<T>> {
    const res = await this.runRequest<IDBValidKey>(store, 'readwrite', (os) => os.put(value));
    if (!res.ok) return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    return { ok: true, data: value };
  }

  async putMany<T>(storeName: StoreName, values: T[]): Promise<DbResult<void>> {
    if (values.length === 0) return { ok: true };
    try {
      const db = await this.openDb();
      return await new Promise<DbResult<void>>((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const item of values) {
          store.put(item);
        }
        tx.oncomplete = () => resolve({ ok: true });
        tx.onerror = () => resolve({ ok: false, ...mapDbError(tx.error) });
      });
    } catch (error) {
      return { ok: false, ...mapDbError(error) };
    }
  }

  async applyBatch(mutations: DbMutation[]): Promise<DbResult<void>> {
    if (!mutations.length) return { ok: true };
    try {
      const db = await this.openDb();
      return await new Promise<DbResult<void>>((resolve) => {
        const tx = db.transaction([...new Set(mutations.map((mutation) => mutation.store))], 'readwrite');
        tx.oncomplete = () => resolve({ ok: true });
        tx.onabort = () => resolve({ ok: false, ...mapDbError(tx.error) });
        try {
          for (const mutation of mutations) {
            const store = tx.objectStore(mutation.store);
            if (mutation.type === 'delete') store.delete(mutation.key);
            else if (mutation.type === 'add') store.add(mutation.value);
            else store.put(mutation.value);
          }
        } catch (error) {
          tx.abort();
          resolve({ ok: false, ...mapDbError(error) });
        }
      });
    } catch (error) {
      return { ok: false, ...mapDbError(error) };
    }
  }

  async delete(store: StoreName, key: string): Promise<DbResult<void>> {
    const res = await this.runRequest<undefined>(store, 'readwrite', (os) => os.delete(key));
    if (!res.ok) return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    return { ok: true };
  }

  async clear(store: StoreName): Promise<DbResult<void>> {
    const res = await this.runRequest<undefined>(store, 'readwrite', (os) => os.clear());
    if (!res.ok) return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    return { ok: true };
  }

  async count(store: StoreName): Promise<DbResult<number>> {
    return this.runRequest<number>(store, 'readonly', (os) => os.count());
  }
}
