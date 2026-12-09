import { getLocalDbDriver } from '../db/createDatabase';
import type { DbResult, LocalDbDriver } from '../db/dbDriver';
import { DB_STORES } from '../db/schema';
import { TA } from '../i18n/ta';
import type { CateringOrder } from '../models/order';
import { cloudJson, cloudRequest } from '../services/cloudApi';

const ownerKey = (id: string) => `cloud-owner:${id}`;
interface StoredOwner { key: string; owner: string }

export class CloudOrderService {
  constructor(private readonly db: LocalDbDriver = getLocalDbDriver()) {}

  async read(id: string): Promise<DbResult<CateringOrder | null>> {
    const stored = await this.db.getByKey<StoredOwner>(DB_STORES.SYSTEM_META, ownerKey(id));
    if (!stored.ok) return { ok: false, errorCode: stored.errorCode };
    if (!stored.data) return { ok: true, data: null };
    try {
      const response = await cloudRequest('order-detail', cloudJson({ id, owner: stored.data.owner }));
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
      const owner = Array.from(crypto.getRandomValues(new Uint8Array(32)),
        (byte) => byte.toString(16).padStart(2, '0')).join('');
      const added = await this.db.add(DB_STORES.SYSTEM_META, { key, owner });
      stored = added.errorCode === 'CONFLICT'
        ? await this.db.getByKey<StoredOwner>(DB_STORES.SYSTEM_META, key)
        : added;
    }
    if (!stored.ok || !stored.data) return { ok: false, errorMessage: TA.home.storageUnavailable };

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
