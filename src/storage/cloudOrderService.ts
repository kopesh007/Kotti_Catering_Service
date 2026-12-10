import { getLocalDbDriver } from '../db/createDatabase';
import type { DbResult, LocalDbDriver } from '../db/dbDriver';
import { DB_STORES } from '../db/schema';
import { TA } from '../i18n/ta';
import type { CateringOrder } from '../models/order';
import { cloudJson, cloudRequest } from '../services/cloudApi';

const ownerKey = (id: string) => `cloud-owner:${id}`;
interface StoredOwner { key: string; owner: string }

export class CloudOrderService {
  constructor(
    private readonly db: LocalDbDriver = getLocalDbDriver(),
    private readonly options: { rememberInSession?: boolean } = {},
  ) {}

  private readSessionOwner(key: string): StoredOwner | undefined {
    if (!this.options.rememberInSession) return undefined;
    try {
      const owner = window.sessionStorage.getItem(key);
      return owner && /^[a-f0-9]{64}$/.test(owner) ? { key, owner } : undefined;
    } catch {
      return undefined;
    }
  }

  private rememberOwner(entry: StoredOwner): void {
    if (!this.options.rememberInSession) return;
    try {
      window.sessionStorage.setItem(entry.key, entry.owner);
    } catch {
      // The in-memory token is sufficient to save, retry, and edit in this tab.
    }
  }

  async read(id: string): Promise<DbResult<CateringOrder | null>> {
    const key = ownerKey(id);
    const stored = await this.db.getByKey<StoredOwner>(DB_STORES.SYSTEM_META, key);
    if (!stored.ok) return { ok: false, errorCode: stored.errorCode };
    const entry = stored.data ?? this.readSessionOwner(key);
    if (!entry) return { ok: true, data: null };
    try {
      const response = await cloudRequest('order-detail', cloudJson({ id, owner: entry.owner }));
      if (response.status === 404) return { ok: true, data: null };
      if (response.ok) return await response.json();
    } catch {
      // The cloud is required for reading an order.
    }
    return { ok: false, errorMessage: navigator.onLine ? TA.cloud.serviceUnavailable : TA.cloud.networkRequired };
  }

  async save(order: CateringOrder, expectedUpdatedAt?: string): Promise<DbResult<CateringOrder>> {
    const key = ownerKey(order.id);
    let stored = await this.db.getByKey<StoredOwner>(DB_STORES.SYSTEM_META, key);
    if (stored.ok && !stored.data) {
      const entry = this.readSessionOwner(key) ?? {
        key,
        owner: Array.from(crypto.getRandomValues(new Uint8Array(32)),
          (byte) => byte.toString(16).padStart(2, '0')).join(''),
      };
      const added = await this.db.add(DB_STORES.SYSTEM_META, entry);
      stored = added.errorCode === 'CONFLICT'
        ? await this.db.getByKey<StoredOwner>(DB_STORES.SYSTEM_META, key)
        : added;
    }
    if (!stored.ok || !stored.data) return { ok: false, errorMessage: TA.home.storageUnavailable };

    this.rememberOwner(stored.data);
    try {
      const { id, orderNumber, customer, createdAt, updatedAt, selectedFoodIds } = order;
      const response = await cloudRequest('order', cloudJson({
        owner: stored.data.owner, expectedUpdatedAt,
        order: { id, orderNumber, customer, createdAt, updatedAt, selectedFoodIds },
      }));
      if (response.ok) return await response.json();
      if (response.status === 409) {
        const result = await response.json().catch(() => null);
        return {
          ok: false,
          errorCode: 'CONFLICT',
          errorMessage: result?.errorCode === 'ORDER_CHANGED' ? TA.home.orderChanged : TA.cloud.catalogChanged,
        };
      }
      if (response.status === 410) return { ok: false, errorCode: 'NOT_FOUND', errorMessage: TA.summary.noActiveOrderTitle };
    } catch {
      // A retry uses the same order ID and owner.
    }
    return { ok: false, errorMessage: navigator.onLine ? TA.cloud.serviceUnavailable : TA.cloud.networkRequired };
  }
}
