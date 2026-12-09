import type { CloudOrderService } from './cloudOrderService';
import { TA } from '../i18n/ta';
import { normalizeCustomer, normalizeSelection, normalizeSnapshots } from '../models/orderRecords';
import { getLocalDbDriver } from '../db/createDatabase';
import type { DbMutation, DbResult, LocalDbDriver } from '../db/dbDriver';
import { DB_STORES } from '../db/schema';
import { ACTIVE_DRAFT_ROW_ID, finalizedDraftKey } from './draftRepository';
import type { CateringOrder } from '../models/order';

function isValidOrderShape(candidate: unknown): candidate is CateringOrder {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.orderNumber === 'string' &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string' &&
    typeof obj.customer === 'object' &&
    obj.customer !== null &&
    Array.isArray(obj.selectedFoodIds)
  );
}

function normalizeOrderRecord(order: CateringOrder): CateringOrder {
  return {
    ...order,
    status: order.status === 'draft' ? 'draft' : 'saved',
    selectedFoodSnapshots: normalizeSnapshots(order.selectedFoodSnapshots),
    selectedFoodIds: normalizeSelection(order.selectedFoodIds),
    usesSampleCatalog:
      typeof order.usesSampleCatalog === 'boolean' ? order.usesSampleCatalog : true,
    schemaVersion: typeof order.schemaVersion === 'number' ? order.schemaVersion : 1,
    customer: normalizeCustomer(order.customer),
  };
}

export class OrderRepository {
  constructor(
    private readonly db: LocalDbDriver = getLocalDbDriver(),
    private readonly cloudOrders?: CloudOrderService,
  ) {}

  async listOrders(): Promise<DbResult<CateringOrder[]>> {
    const res = await this.db.getAll<unknown>(DB_STORES.ORDERS);
    if (!res.ok) {
      return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    }
    const validOrders = (res.data ?? [])
      .filter(isValidOrderShape)
      .map(normalizeOrderRecord)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { ok: true, data: validOrders };
  }

  async getOrderById(id: string): Promise<DbResult<CateringOrder | null>> {
    if (this.cloudOrders) return this.cloudOrders.read(id);
    const res = await this.db.getByKey<unknown>(DB_STORES.ORDERS, id);
    if (!res.ok) {
      return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    }
    if (!res.data || !isValidOrderShape(res.data)) {
      return { ok: true, data: null };
    }
    return { ok: true, data: normalizeOrderRecord(res.data) };
  }

  async saveOrder(order: CateringOrder): Promise<DbResult<CateringOrder>> {
    return this.db.put(DB_STORES.ORDERS, order);
  }

  async finalizeOrder(
    order: CateringOrder,
    draftId = ACTIVE_DRAFT_ROW_ID,
    expectedUpdatedAt?: string,
  ): Promise<DbResult<CateringOrder>> {
    if (expectedUpdatedAt !== undefined) {
      if (!this.cloudOrders) {
        const currentResult = await this.getOrderById(order.id);
        if (!currentResult.ok) return { ok: false, errorCode: currentResult.errorCode, errorMessage: currentResult.errorMessage };
        if (currentResult.data?.updatedAt !== expectedUpdatedAt) {
          return { ok: false, errorCode: 'CONFLICT', errorMessage: TA.home.orderChanged };
        }
      }
      const minimumTime = Date.parse(expectedUpdatedAt) + 1;
      const saved = {
        ...order,
        updatedAt: new Date(Math.max(Date.now(), Number.isFinite(minimumTime) ? minimumTime : 0)).toISOString(),
      };
      return this.writeFinalOrder(saved, draftId, this.revisionClaim(order.id, expectedUpdatedAt), expectedUpdatedAt);
    }

    // The provisional number supplies the date. Reserve the next number in
    // the same transaction as the save, so two open tabs cannot claim it.
    const dayPrefix = order.orderNumber.replace(/\d+$/, '');
    const reservationPrefix = `order-number:${dayPrefix}`;
    const [orders, reservations] = await Promise.all([
      this.db.getAll<CateringOrder>(DB_STORES.ORDERS),
      this.db.getAll<{ key: string }>(DB_STORES.SYSTEM_META),
    ]);
    const failed = !orders.ok ? orders : !reservations.ok ? reservations : null;
    if (failed) return { ok: false, errorCode: failed.errorCode, errorMessage: failed.errorMessage };
    const maxSequence = (values: (string | undefined)[], prefix: string) => values.reduce((latest, value) => {
      const suffix = typeof value === 'string' && value.startsWith(prefix) ? value.slice(prefix.length) : '';
      const sequence = /^(\d{1,9})(?:-[A-F0-9]{12})?$/.exec(suffix)?.[1];
      return sequence ? Math.max(latest, Number(sequence)) : latest;
    }, 0);
    let sequence = 1 + Math.max(
      maxSequence((orders.data ?? []).map((entry) => entry?.orderNumber), dayPrefix),
      maxSequence((reservations.data ?? []).map((entry) => entry?.key), reservationPrefix),
    );
    for (let retry = 0; retry < 25; retry += 1, sequence += 1) {
      const deviceIndependentSuffix = this.cloudOrders ? `-${order.id.slice(-12).toUpperCase()}` : '';
      const number = dayPrefix + String(sequence).padStart(3, '0') + deviceIndependentSuffix;
      const result = await this.writeFinalOrder({ ...order, orderNumber: number }, draftId, {
        type: 'add', store: DB_STORES.SYSTEM_META, value: { key: `order-number:${number}`, value: order.id },
      });
      if (result.ok || result.errorCode !== 'CONFLICT' || result.errorMessage === TA.cloud.catalogChanged) return result;
    }
    return { ok: false, errorCode: 'CONFLICT', errorMessage: TA.home.orderChanged };
  }

  private revisionClaim(id: string, updatedAt: string): DbMutation {
    return { type: 'add', store: DB_STORES.SYSTEM_META,
      value: { key: `order-revision:${id}:${updatedAt}`, value: true } };
  }

  private async writeFinalOrder(order: CateringOrder, draftId: string, claim: DbMutation, expectedUpdatedAt?: string): Promise<DbResult<CateringOrder>> {
    if (this.cloudOrders) {
      const remote = await this.cloudOrders.save(order, expectedUpdatedAt);
      if (!remote.ok || !remote.data) return remote;
      order = remote.data;
    }
    const mutations: DbMutation[] = [
      claim,
      { type: 'put', store: DB_STORES.ORDERS, value: order },
      { type: 'delete', store: DB_STORES.ORDER_DRAFTS, key: draftId },
    ];
    const draftKey = draftId === ACTIVE_DRAFT_ROW_ID ? null : finalizedDraftKey(draftId);
    if (draftKey) mutations.unshift({ type: 'add', store: DB_STORES.SYSTEM_META, value: { key: draftKey, value: order.id } });

    const result = await this.db.applyBatch(mutations);
    if (result.errorCode === 'CONFLICT' && draftKey) {
      const finalized = await this.db.getByKey(DB_STORES.SYSTEM_META, draftKey);
      if (!finalized.ok) return { ok: false, errorCode: finalized.errorCode, errorMessage: finalized.errorMessage };
      if (finalized.data) return { ok: false, errorCode: 'DRAFT_FINALIZED', errorMessage: TA.home.draftAlreadySaved };
    }
    return result.ok ? { ok: true, data: order } : {
      ok: false, errorCode: result.errorCode,
      errorMessage: result.errorCode === 'CONFLICT' ? TA.home.orderChanged : result.errorMessage,
    };
  }

  async deleteOrder(id: string): Promise<DbResult<void>> {
    const current = await this.getOrderById(id);
    if (!current.ok) return { ok: false, errorCode: current.errorCode, errorMessage: current.errorMessage };
    if (!current.data) return this.db.delete(DB_STORES.ORDERS, id);
    return this.db.applyBatch([
      this.revisionClaim(id, current.data.updatedAt),
      { type: 'delete', store: DB_STORES.ORDERS, key: id },
    ]);
  }

}

export const defaultOrderRepository = new OrderRepository();
