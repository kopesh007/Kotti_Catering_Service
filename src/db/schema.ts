export const DB_NAME = 'kotti_catering_web_db';
export const DB_VERSION = 1;

export const DB_STORES = {
  CATEGORIES: 'categories',
  FOOD_ITEMS: 'food_items',
  MEDIA_ASSETS: 'media_assets',
  ORDERS: 'orders',
  ORDER_DRAFTS: 'order_drafts',
  SYSTEM_META: 'system_meta',
} as const;

export type StoreName = (typeof DB_STORES)[keyof typeof DB_STORES];

export const DB_INDEXES = {
  FOOD_ITEMS_BY_CATEGORY: 'by_categoryId',
  ORDERS_BY_UPDATED_AT: 'by_updatedAt',
} as const;

export function applySchemaUpgrade(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(DB_STORES.CATEGORIES)) {
    db.createObjectStore(DB_STORES.CATEGORIES, { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains(DB_STORES.FOOD_ITEMS)) {
    const foodStore = db.createObjectStore(DB_STORES.FOOD_ITEMS, { keyPath: 'id' });
    foodStore.createIndex(DB_INDEXES.FOOD_ITEMS_BY_CATEGORY, 'categoryId', { unique: false });
  }

  if (!db.objectStoreNames.contains(DB_STORES.MEDIA_ASSETS)) {
    db.createObjectStore(DB_STORES.MEDIA_ASSETS, { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains(DB_STORES.ORDERS)) {
    const orderStore = db.createObjectStore(DB_STORES.ORDERS, { keyPath: 'id' });
    orderStore.createIndex(DB_INDEXES.ORDERS_BY_UPDATED_AT, 'updatedAt', { unique: false });
  }

  if (!db.objectStoreNames.contains(DB_STORES.ORDER_DRAFTS)) {
    db.createObjectStore(DB_STORES.ORDER_DRAFTS, { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains(DB_STORES.SYSTEM_META)) {
    db.createObjectStore(DB_STORES.SYSTEM_META, { keyPath: 'key' });
  }
}
