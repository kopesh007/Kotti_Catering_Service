import { TA } from '../i18n/ta';
import { normalizeCustomer, normalizeSelection } from '../models/orderRecords';
import { getLocalDbDriver } from '../db/createDatabase';
import type { DbResult, LocalDbDriver } from '../db/dbDriver';
import { DB_STORES } from '../db/schema';
import type { OrderDraft } from '../models/order';

export const ACTIVE_DRAFT_ROW_ID = 'active_draft';
export const finalizedDraftKey = (draftId: string) => `finalized-draft:${draftId}`;

interface StoredDraftRow extends OrderDraft {
  id: string;
}

export class DraftRepository {
  constructor(private readonly db: LocalDbDriver = getLocalDbDriver()) {}

  async loadDraft(): Promise<DbResult<OrderDraft | null>> {
    const res = await this.db.getAll<Partial<StoredDraftRow>>(DB_STORES.ORDER_DRAFTS);
    if (!res.ok) {
      return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    }
    const candidates = (res.data ?? [])
      .filter((row): row is Partial<OrderDraft> & { id: string } =>
        typeof row?.id === 'string' && Boolean(row.customer) && typeof row.customer === 'object')
      .sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
    for (const draft of candidates) {
      const finalized = await this.isFinalized(draft.id);
      if (!finalized.ok) return { ok: false, errorCode: finalized.errorCode, errorMessage: finalized.errorMessage };
      if (finalized.data) continue;
      return {
        ok: true,
        data: {
          ...(draft.id !== ACTIVE_DRAFT_ROW_ID ? { draftId: draft.id } : {}),
          ...(typeof draft.editingOrderUpdatedAt === 'string' ? { editingOrderUpdatedAt: draft.editingOrderUpdatedAt } : {}),
          editingOrderId: typeof draft.editingOrderId === 'string' ? draft.editingOrderId : null,
          customer: normalizeCustomer(draft.customer),
          selectedFoodIds: normalizeSelection(draft.selectedFoodIds),
          updatedAt: typeof draft.updatedAt === 'string' ? draft.updatedAt : new Date().toISOString(),
        },
      };
    }
    return { ok: true, data: null };
  }

  async saveDraft(draft: OrderDraft): Promise<DbResult<void>> {
    const row: StoredDraftRow = { ...draft, id: draft.draftId ?? ACTIVE_DRAFT_ROW_ID };
    const beforeWrite = await this.isFinalized(row.id);
    if (!beforeWrite.ok) return { ok: false, errorCode: beforeWrite.errorCode, errorMessage: beforeWrite.errorMessage };
    if (beforeWrite.data) return { ok: false, errorCode: 'DRAFT_FINALIZED', errorMessage: TA.home.draftAlreadySaved };
    const res = await this.db.put(DB_STORES.ORDER_DRAFTS, row);
    if (!res.ok) return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };

    // Another tab may finalize the draft while this tab is writing it.
    const finalized = await this.isFinalized(row.id);
    if (!finalized.ok) return { ok: false, errorCode: finalized.errorCode, errorMessage: finalized.errorMessage };
    if (!finalized.data) return { ok: true };
    await this.clearDraft(row.id);
    return { ok: false, errorCode: 'DRAFT_FINALIZED', errorMessage: TA.home.draftAlreadySaved };
  }

  private async isFinalized(draftId: string): Promise<DbResult<boolean>> {
    if (draftId === ACTIVE_DRAFT_ROW_ID) return { ok: true, data: false };
    const result = await this.db.getByKey(DB_STORES.SYSTEM_META, finalizedDraftKey(draftId));
    return result.ok
      ? { ok: true, data: Boolean(result.data) }
      : { ok: false, errorCode: result.errorCode, errorMessage: result.errorMessage };
  }

  async clearDraft(draftId = ACTIVE_DRAFT_ROW_ID): Promise<DbResult<void>> {
    return this.db.delete(DB_STORES.ORDER_DRAFTS, draftId);
  }
}

export const defaultDraftRepository = new DraftRepository();
