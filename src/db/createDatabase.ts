import { SAMPLE_FOOD_CATEGORIES, SAMPLE_FOOD_ITEMS, SAMPLE_MEDIA_ASSETS } from '../data/sampleCatalog.ts';
import type { DbMutation, DbResult, LocalDbDriver } from './dbDriver';
import { IndexedDbDriver } from './indexedDbDriver.ts';
import { DB_STORES } from './schema.ts';

interface CatalogMarker { key: string; value: unknown }

const CATALOG_MARKER = 'catalog_seeded_v1';
const LEGACY_CATALOG_MARKER = 'catalog_seeded_v4';
const LEGACY_IMPORT_MARKER = 'legacy_ls_migrated_v1';
const CREDENTIAL_KEY = 'admin_credential';
let initPromise: Promise<void> | null = null;
const driver = new IndexedDbDriver();

export function getLocalDbDriver(): LocalDbDriver {
  return driver;
}

function dataFrom<T>(result: DbResult<T>): T {
  if (!result.ok) throw new Error(result.errorMessage ?? 'Could not read or update Kotti storage.');
  return result.data as T;
}

function readLegacyJson(key: string): unknown {
  try {
    const value = window.localStorage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

async function migrateLegacyLocalStorage(db: LocalDbDriver): Promise<void> {
  if (typeof window === 'undefined') return;
  const migrated = dataFrom(await db.getByKey<CatalogMarker>(DB_STORES.SYSTEM_META, LEGACY_IMPORT_MARKER));
  if (migrated) return;

  const toWrite: DbMutation[] = [];
  const legacyOrders = readLegacyJson('kotti_catering_v1_orders');
  if (Array.isArray(legacyOrders)) {
    const existing = new Set(dataFrom(await db.getAll<{ id: string }>(DB_STORES.ORDERS)).map(({ id }) => id));
    for (const order of legacyOrders) {
      if (!order || typeof order.id !== 'string' || !order.id || existing.has(order.id)) continue;
      toWrite.push({ type: 'add', store: DB_STORES.ORDERS, value: order });
      existing.add(order.id);
    }
  }

  const legacyCredential = readLegacyJson('kotti_catering_v1_admin_credential');
  if (legacyCredential && typeof legacyCredential === 'object' && !Array.isArray(legacyCredential)) {
    const current = dataFrom(await db.getByKey<CatalogMarker>(DB_STORES.SYSTEM_META, CREDENTIAL_KEY));
    if (!current) toWrite.push({ type: 'add', store: DB_STORES.SYSTEM_META,
      value: { key: CREDENTIAL_KEY, value: legacyCredential } });
  }
  toWrite.push({ type: 'add', store: DB_STORES.SYSTEM_META,
    value: { key: LEGACY_IMPORT_MARKER, value: true } });
  const imported = await db.applyBatch(toWrite);
  if (imported.errorCode === 'CONFLICT' &&
      dataFrom(await db.getByKey<CatalogMarker>(DB_STORES.SYSTEM_META, LEGACY_IMPORT_MARKER))) return;
  dataFrom(imported);
}

export async function initializeLocalDatabase(db: LocalDbDriver = getLocalDbDriver()): Promise<void> {
  const [knownCatalog, previousCatalog] = await Promise.all([
    db.getByKey<CatalogMarker>(DB_STORES.SYSTEM_META, CATALOG_MARKER),
    db.getByKey<CatalogMarker>(DB_STORES.SYSTEM_META, LEGACY_CATALOG_MARKER),
  ]);
  const marker = dataFrom(knownCatalog);
  if (!marker?.value) {
    const hadCatalog = Boolean(dataFrom(previousCatalog)?.value);
    const [categories, items, media] = await Promise.all([
      db.count(DB_STORES.CATEGORIES), db.count(DB_STORES.FOOD_ITEMS), db.getAll<{ id: string }>(DB_STORES.MEDIA_ASSETS),
    ]);
    const fresh = !hadCatalog && dataFrom(categories) === 0 && dataFrom(items) === 0;
    const loadedMedia = new Set(dataFrom(media).map(({ id }) => id));
    const batch: DbMutation[] = [
      ...SAMPLE_MEDIA_ASSETS.filter(({ id }) => !loadedMedia.has(id))
        .map((value): DbMutation => ({ type: 'put', store: DB_STORES.MEDIA_ASSETS, value })),
      { type: marker ? 'put' : 'add', store: DB_STORES.SYSTEM_META, value: { key: CATALOG_MARKER, value: true } },
    ];
    if (fresh) {
      batch.push(
        ...SAMPLE_FOOD_CATEGORIES.map((value): DbMutation => ({ type: 'put', store: DB_STORES.CATEGORIES, value })),
        ...SAMPLE_FOOD_ITEMS.map((value): DbMutation => ({ type: 'put', store: DB_STORES.FOOD_ITEMS, value })),
      );
    }
    const seeded = await db.applyBatch(batch);
    const seededElsewhere = seeded.errorCode === 'CONFLICT' &&
      dataFrom(await db.getByKey<CatalogMarker>(DB_STORES.SYSTEM_META, CATALOG_MARKER))?.value;
    if (!seededElsewhere) dataFrom(seeded);
  }
  await migrateLegacyLocalStorage(db);
}

export function ensureDatabaseReady(): Promise<void> {
  initPromise ??= initializeLocalDatabase().catch((error: unknown) => {
    initPromise = null;
    throw error;
  });
  return initPromise;
}
