import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_FOOD_CATEGORIES, SAMPLE_FOOD_ITEMS } from '../src/data/sampleCatalog';
import { initializeLocalDatabase } from '../src/db/createDatabase';
import type { DbResult, LocalDbDriver } from '../src/db/dbDriver';
import { MemoryDbDriver } from '../src/db/memoryDbDriver';
import { DB_STORES } from '../src/db/schema';
import { createOrUpdateOrder, groupOrderFoodByCategory } from '../src/services/orderService';
import { CloudOrderService } from '../src/storage/cloudOrderService';
import { CatalogRepository } from '../src/storage/catalogRepository';
import { DraftRepository } from '../src/storage/draftRepository';
import { MediaRepository } from '../src/storage/mediaRepository';
import { OrderRepository } from '../src/storage/orderRepository';

describe('Local DB (IndexedDB / MemoryDbDriver) repositories & media assets', () => {
  it('seeds categories, food items, and media assets on initialization', async () => {
    const db = new MemoryDbDriver();
    await initializeLocalDatabase(db);

    const catalogRepo = new CatalogRepository(db);
    const catalog = await catalogRepo.getCatalog();
    expect(catalog.categories).toHaveLength(4);
    expect(catalog.items).toHaveLength(55);

    const mediaRepo = new MediaRepository(db);
    const assets = await mediaRepo.listAssets();
    expect(assets.ok).toBe(true);
    expect(assets.data?.length).toBe(14);
  });

  it('keeps catalog edits from older installations and does not reseed intentionally empty catalogs', async () => {
    const previous = new MemoryDbDriver();
    await previous.put(DB_STORES.CATEGORIES, SAMPLE_FOOD_CATEGORIES[0]);
    await previous.put(DB_STORES.FOOD_ITEMS, { ...SAMPLE_FOOD_ITEMS[0], nameTa: 'எங்கள் இட்லி' });
    await initializeLocalDatabase(previous);
    expect((await new CatalogRepository(previous).getCatalog()).items.map((item) => item.nameTa)).toEqual(['எங்கள் இட்லி']);

    const removed = new MemoryDbDriver();
    await removed.put(DB_STORES.SYSTEM_META, { key: 'catalog_seeded_v4', value: true });
    await initializeLocalDatabase(removed);
    const empty = await new CatalogRepository(removed).getCatalog();
    expect(empty.categories).toEqual([]);
    expect(empty.items).toEqual([]);
  });

  it('can initialize from two tabs while preserving existing records', async () => {
    const db = new MemoryDbDriver();
    await Promise.all([initializeLocalDatabase(db), initializeLocalDatabase(db)]);
    const catalog = new CatalogRepository(db);
    const original = (await catalog.getCatalog()).items[0];
    await catalog.updateFoodItem({ id: original.id, nameTa: 'எங்கள் உணவு' });
    await Promise.all([initializeLocalDatabase(db), initializeLocalDatabase(db)]);
    expect((await catalog.getCatalog()).items.find((entry) => entry.id === original.id)?.nameTa).toBe('எங்கள் உணவு');
  });

  it('rolls back the saved order and draft removal together when finalization fails', async () => {
    class FailingFinalizeDb extends MemoryDbDriver {
      failNextBatch = true;
      override async applyBatch(mutations: Parameters<MemoryDbDriver['applyBatch']>[0]): Promise<DbResult<void>> {
        if (this.failNextBatch) {
          this.failNextBatch = false;
          return { ok: false, errorCode: 'QUOTA_EXCEEDED' };
        }
        return super.applyBatch(mutations);
      }
    }
    const db = new FailingFinalizeDb();
    const drafts = new DraftRepository(db);
    const orders = new OrderRepository(db);
    const draft = {
      editingOrderId: null,
      customer: { customerName: 'செந்தில்', phoneNumber: '9876543210', ceremonyType: 'திருமணம்',
        eventDate: '2026-12-25', eventLocation: 'திருச்சி', additionalNotes: '' },
      selectedFoodIds: SAMPLE_FOOD_ITEMS.slice(0, 3).map((item) => item.id),
      updatedAt: '2026-12-25T04:00:00.000Z',
    };
    const order = createOrUpdateOrder({ existingOrderCount: 0, customer: draft.customer,
      selectedFoodIds: draft.selectedFoodIds, categories: SAMPLE_FOOD_CATEGORIES,
      items: SAMPLE_FOOD_ITEMS, usesSampleCatalog: true });
    await drafts.saveDraft(draft);
    expect((await orders.finalizeOrder(order)).ok).toBe(false);
    expect((await drafts.loadDraft()).data).toEqual(draft);
    expect((await orders.listOrders()).data).toEqual([]);
    expect((await orders.finalizeOrder(order)).ok).toBe(true);
    expect((await drafts.loadDraft()).data).toBeNull();
    expect((await orders.listOrders()).data?.map((entry) => entry.id)).toEqual([order.id]);
  });

  it('keeps multiple drafts isolated and allocates unique order references across concurrent saves', async () => {
    const db = new MemoryDbDriver();
    const drafts = new DraftRepository(db);
    const orders = new OrderRepository(db);
    const customer = { customerName: 'செந்தில்', phoneNumber: '9876543210', ceremonyType: 'திருமணம்',
      eventDate: '2026-12-25', eventLocation: 'திருச்சி', additionalNotes: '' };
    const selection = SAMPLE_FOOD_ITEMS.slice(0, 3).map((item) => item.id);
    const make = () => createOrUpdateOrder({ existingOrderCount: 0, customer,
      selectedFoodIds: selection, categories: SAMPLE_FOOD_CATEGORIES, items: SAMPLE_FOOD_ITEMS,
      usesSampleCatalog: true });
    await drafts.saveDraft({ draftId: 'draft_a', editingOrderId: null, customer, selectedFoodIds: selection,
      updatedAt: '2026-12-25T04:00:00.000Z' });
    await drafts.saveDraft({ draftId: 'draft_b', editingOrderId: null, customer, selectedFoodIds: selection,
      updatedAt: '2026-12-25T04:01:00.000Z' });
    const first = await orders.finalizeOrder(make(), 'draft_a');
    expect((await drafts.loadDraft()).data?.draftId).toBe('draft_b');

    const [second, third] = await Promise.all([
      orders.finalizeOrder(make(), 'draft_b'),
      orders.finalizeOrder(make(), 'draft_c'),
    ]);
    expect([first.ok, second.ok, third.ok]).toEqual([true, true, true]);
    expect(new Set([first.data?.orderNumber, second.data?.orderNumber, third.data?.orderNumber]).size).toBe(3);
    await orders.deleteOrder(third.data!.id);
    const fourth = await orders.finalizeOrder(make(), 'draft_d');
    expect(fourth.data?.orderNumber).not.toBe(third.data?.orderNumber);
    expect((await drafts.loadDraft()).data).toBeNull();
  });

  it('allows only one tab to finalize a shared draft and suppresses stale autosaves', async () => {
    const db = new MemoryDbDriver();
    const drafts = new DraftRepository(db);
    const orders = new OrderRepository(db);
    const customer = { customerName: 'செந்தில்', phoneNumber: '9876543210', ceremonyType: 'திருமணம்',
      eventDate: '2026-12-25', eventLocation: 'திருச்சி', additionalNotes: '' };
    const selectedFoodIds = SAMPLE_FOOD_ITEMS.slice(0, 3).map((item) => item.id);
    const draft = { draftId: 'shared_draft', editingOrderId: null, customer, selectedFoodIds, updatedAt: '2026-12-25T04:01:00.000Z' };
    const make = () => createOrUpdateOrder({ existingOrderCount: 0, customer, selectedFoodIds,
      categories: SAMPLE_FOOD_CATEGORIES, items: SAMPLE_FOOD_ITEMS, usesSampleCatalog: true });
    await drafts.saveDraft(draft);

    const attempts = await Promise.all([orders.finalizeOrder(make(), draft.draftId), orders.finalizeOrder(make(), draft.draftId)]);
    expect(attempts.filter((result) => result.ok)).toHaveLength(1);
    expect(attempts.find((result) => !result.ok)?.errorCode).toBe('DRAFT_FINALIZED');
    expect((await drafts.saveDraft(draft)).errorCode).toBe('DRAFT_FINALIZED');
    expect((await drafts.loadDraft()).data).toBeNull();
    expect((await orders.listOrders()).data).toHaveLength(1);
  });

  it('requires a cloud response before saving and retries with the same order owner', async () => {
    const db = new MemoryDbDriver();
    const cloud = new CloudOrderService(db);
    const repository = new OrderRepository(db, cloud);
    const order = createOrUpdateOrder({
      existingOrderCount: 0,
      customer: {
        customerName: 'செந்தில்', phoneNumber: '9876543210', ceremonyType: 'திருமணம்',
        eventDate: '2027-02-01', eventLocation: 'திருச்சி', additionalNotes: '', service: { type: 'labour' },
      },
      selectedFoodIds: SAMPLE_FOOD_ITEMS.slice(0, 3).map(({ id }) => id),
      categories: SAMPLE_FOOD_CATEGORIES,
      items: SAMPLE_FOOD_ITEMS,
      usesSampleCatalog: true,
    });
    order.id = `order_${crypto.randomUUID()}`;
    const upload = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Offline'))
      .mockImplementationOnce(async (_, init) => {
        const submitted = JSON.parse(String(init?.body)).order;
        return Response.json({ ok: true, data: { ...order, ...submitted } }, { status: 201 });
      });
    try {
      expect((await repository.finalizeOrder(order, 'draft_cloud_retry')).ok).toBe(false);
      expect((await repository.listOrders()).data).toHaveLength(0);
      const saved = (await repository.finalizeOrder(order, 'draft_cloud_retry')).data!;
      expect(saved.orderNumber).toMatch(/-[A-F0-9]{12}$/);
      const owners = upload.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).owner);
      expect(owners[0]).toBe(owners[1]);

      const edited = { ...saved, customer: { ...saved.customer, additionalNotes: 'Updated' } };
      const committed = { ...edited, updatedAt: new Date(Date.parse(saved.updatedAt) + 1).toISOString() };
      upload.mockRejectedValueOnce(new TypeError('Response lost')).mockImplementationOnce(async (url, init) => {
        expect(String(url)).toContain('action=order');
        expect(JSON.parse(String(init?.body)).expectedUpdatedAt).toBe(saved.updatedAt);
        return Response.json({ ok: true, data: committed });
      });
      expect((await repository.finalizeOrder(edited, 'draft_edit_retry', saved.updatedAt)).ok).toBe(false);
      expect((await repository.finalizeOrder(edited, 'draft_edit_retry', saved.updatedAt)).data).toEqual(committed);
    } finally {
      upload.mockRestore();
    }
  });

  it('keeps an existing order’s missing dishes and rejects a stale edit', async () => {
    const db = new MemoryDbDriver();
    const orders = new OrderRepository(db);
    const customer = { customerName: 'ராமு', phoneNumber: '9876543210', ceremonyType: 'திருமணம்',
      eventDate: '2026-12-25', eventLocation: 'திருச்சி', additionalNotes: '' };
    const selectedFoodIds = SAMPLE_FOOD_ITEMS.slice(0, 3).map((item) => item.id);
    const original = createOrUpdateOrder({ existingOrderCount: 0, customer, selectedFoodIds,
      categories: SAMPLE_FOOD_CATEGORIES, items: SAMPLE_FOOD_ITEMS, usesSampleCatalog: true });
    const stored = (await orders.finalizeOrder(original)).data!;
    const edited = createOrUpdateOrder({ existingOrder: stored, existingOrderCount: 1,
      customer: { ...customer, additionalNotes: 'புதிய குறிப்பு' }, selectedFoodIds,
      categories: [], items: [], usesSampleCatalog: true });
    expect(edited.selectedFoodSnapshots).toEqual(stored.selectedFoodSnapshots);
    const [a, b] = await Promise.all([
      orders.finalizeOrder(edited, 'draft_edit_a', stored.updatedAt),
      orders.finalizeOrder({ ...edited, customer }, 'draft_edit_b', stored.updatedAt),
    ]);
    expect([a, b].filter((result) => result.ok)).toHaveLength(1);
    expect([a, b].find((result) => !result.ok)?.errorCode).toBe('CONFLICT');
  });

  it('persists binary image Blobs in media_assets and resolves them cleanly', async () => {
    const db = new MemoryDbDriver();
    const mediaRepo = new MediaRepository(db);

    const fakeBlob = new Blob(['fake-image-bytes'], { type: 'image/png' });
    const saved = await mediaRepo.saveImageBlob(fakeBlob, 'custom-dish.png');

    expect(saved.ok).toBe(true);
    expect(saved.data?.sourceType).toBe('blob');
    expect(saved.data?.byteSize).toBe(fakeBlob.size);

    const fetched = await mediaRepo.getAssetById(saved.data!.id);
    expect(fetched.ok).toBe(true);
    expect(fetched.data?.fileName).toBe('custom-dish.png');
  });

  it('persists, reopens, and deletes orders and drafts asynchronously', async () => {
    const db = new MemoryDbDriver();
    const orderRepo = new OrderRepository(db);
    const draftRepo = new DraftRepository(db);

    const created = createOrUpdateOrder({
      existingOrderCount: 0,
      customer: {
        customerName: 'செந்தில்',
        phoneNumber: '+91 9876543210',
        ceremonyType: 'திருமணம்',
        eventDate: '2026-12-25',
        eventLocation: 'திருச்சி மண்டபம்',
        additionalNotes: 'வாழை இலை விருந்து',
      },
      selectedFoodIds: ['item_sample_idli', 'item_sample_payasam'],
      categories: SAMPLE_FOOD_CATEGORIES,
      items: SAMPLE_FOOD_ITEMS,
      usesSampleCatalog: true,
    });

    const saveRes = await orderRepo.saveOrder(created);
    expect(saveRes.ok).toBe(true);

    const reopened = await orderRepo.getOrderById(created.id);
    expect(reopened.ok).toBe(true);
    expect(reopened.data?.customer.phoneNumber).toBe('9876543210');

    const grouped = groupOrderFoodByCategory(
      reopened.data!,
      SAMPLE_FOOD_CATEGORIES,
      SAMPLE_FOOD_ITEMS
    );
    expect(grouped).toHaveLength(2);
    expect(grouped[0].items[0].imageRef).toBe('./images/food/idli.jpg');
    expect(grouped[1].items[0].imageRef).toBe('./images/food/payasam.jpg');

    await draftRepo.saveDraft({
      editingOrderId: null,
      customer: created.customer,
      selectedFoodIds: ['item_sample_idli'],
      updatedAt: '2026-12-07T10:00:00.000Z',
    });
    const loadedDraft = await draftRepo.loadDraft();
    expect(loadedDraft.ok).toBe(true);
    expect(loadedDraft.data?.customer.customerName).toBe('செந்தில்');

    const delRes = await orderRepo.deleteOrder(created.id);
    expect(delRes.ok).toBe(true);
    expect((await orderRepo.listOrders()).data).toEqual([]);
  });

  it('surfaces DB quota and availability errors gracefully', async () => {
    const failingDb: LocalDbDriver = {
      driverName: 'indexeddb',
      add: async () => ({ ok: false, errorCode: 'QUOTA_EXCEEDED' }),
      getAll: async <T,>() => ({
        ok: false,
        errorCode: 'DB_UNAVAILABLE',
        errorMessage: 'DB unavailable',
      }) as DbResult<T[]>,
      getByKey: async <T,>() => ({
        ok: false,
        errorCode: 'DB_UNAVAILABLE',
        errorMessage: 'DB unavailable',
      }) as DbResult<T | null>,
      getByIndex: async <T,>() => ({ ok: true, data: [] }) as DbResult<T[]>,
      put: async <T,>() => ({
        ok: false,
        errorCode: 'QUOTA_EXCEEDED',
        errorMessage: 'Quota exceeded',
      }) as DbResult<T>,
      applyBatch: async () => ({ ok: true }),
      putMany: async () => ({ ok: true }),
      delete: async () => ({ ok: true }),
      clear: async () => ({ ok: true }),
      count: async () => ({ ok: true, data: 0 }),
    };

    const orderRepo = new OrderRepository(failingDb);
    const listRes = await orderRepo.listOrders();
    expect(listRes.ok).toBe(false);
    expect(listRes.errorCode).toBe('DB_UNAVAILABLE');

    const draftRepo = new DraftRepository(failingDb);
    const draftSave = await draftRepo.saveDraft({
      editingOrderId: null,
      customer: {
        customerName: 'ராஜா',
        phoneNumber: '9876543210',
        ceremonyType: 'கிரஹப்பிரவேசம்',
        eventDate: '2026-12-18',
        eventLocation: 'சேலம்',
        additionalNotes: '',
      },
      selectedFoodIds: [],
      updatedAt: new Date().toISOString(),
    });
    expect(draftSave.ok).toBe(false);
    expect(draftSave.errorCode).toBe('QUOTA_EXCEEDED');
    expect(DB_STORES.MEDIA_ASSETS).toBe('media_assets');
  });

  it('supports Admin CRUD on categories and food items while filtering inactive items for users', async () => {
    const db = new MemoryDbDriver();
    await initializeLocalDatabase(db);
    const catalogRepo = new CatalogRepository(db);

    const createdCat = await catalogRepo.createCategory({
      nameTa: 'சிறப்பு வகை',
      descriptionTa: 'மாலை விருந்து',
      isActive: true,
    });
    expect(createdCat.ok).toBe(true);
    const catId = createdCat.data!.id;

    const createdItem = await catalogRepo.createFoodItem({
      categoryId: catId,
      nameTa: 'பாதாம் பால்',
      imageRef: './images/food/payasam.jpg',
      isAvailable: true,
    });
    expect(createdItem.ok).toBe(true);
    const itemId = createdItem.data!.id;

    let userCatalog = await catalogRepo.getCatalog({ includeInactive: false });
    expect(userCatalog.categories.some((c) => c.id === catId)).toBe(true);
    expect(userCatalog.items.some((i) => i.id === itemId)).toBe(true);
    expect(userCatalog.isSampleOnly).toBe(false);

    // Hide item from User Portal while keeping visible in Admin Portal
    await catalogRepo.updateFoodItem({ id: itemId, isAvailable: false });
    userCatalog = await catalogRepo.getCatalog({ includeInactive: false });
    expect(userCatalog.items.some((i) => i.id === itemId)).toBe(false);

    const adminCatalog = await catalogRepo.getCatalog({ includeInactive: true });
    expect(adminCatalog.items.some((i) => i.id === itemId)).toBe(true);

    // Deleting category removes its items cleanly
    const delCat = await catalogRepo.deleteCategory(catId);
    expect(delCat.ok).toBe(true);
    expect(delCat.data?.deletedItemsCount).toBe(1);

    const afterDelete = await catalogRepo.getCatalog({ includeInactive: true });
    expect(afterDelete.categories.some((c) => c.id === catId)).toBe(false);
    expect(afterDelete.items.some((i) => i.id === itemId)).toBe(false);
  });

  it('stores the food and uploaded photo together and allows editing without a second upload', async () => {
    class FailingUploadDb extends MemoryDbDriver {
      rejectUploads = true;
      override async applyBatch(mutations: Parameters<MemoryDbDriver['applyBatch']>[0]): Promise<DbResult<void>> {
        if (this.rejectUploads && mutations.some((entry) => entry.type === 'add' && entry.store === DB_STORES.MEDIA_ASSETS)) {
          return { ok: false, errorCode: 'QUOTA_EXCEEDED' };
        }
        return super.applyBatch(mutations);
      }
    }
    const db = new FailingUploadDb();
    await initializeLocalDatabase(db);
    const catalog = new CatalogRepository(db);
    const media = new MediaRepository(db);
    const initialAssetCount = (await media.listAssets()).data!.length;
    const input = {
      nameTa: 'புதிய இட்லி',
      categoryId: 'cat_sample_breakfast',
      photo: new File(['test bytes'], 'idli.png', { type: 'image/png' }),
    };
    expect((await catalog.createFoodItem(input)).errorCode).toBe('QUOTA_EXCEEDED');
    expect((await catalog.getCatalog()).items.some((item) => item.nameTa === input.nameTa)).toBe(false);
    expect((await media.listAssets()).data).toHaveLength(initialAssetCount);

    db.rejectUploads = false;
    const created = (await catalog.createFoodItem(input)).data!;
    expect((await media.getAssetById(created.imageAssetId!)).data?.fileName).toBe('idli.png');
    const edited = await catalog.updateFoodItem({ id: created.id, nameTa: 'நெய் இட்லி' });
    expect(edited.data?.imageAssetId).toBe(created.imageAssetId);
    expect((await media.listAssets()).data).toHaveLength(initialAssetCount + 1);
  });

  it('keeps a shared dish in the other meal and preserves its selection identity', async () => {
    const db = new MemoryDbDriver();
    await initializeLocalDatabase(db);
    const catalog = new CatalogRepository(db);
    const breakfast = 'cat_sample_breakfast';
    const dinner = 'cat_sample_dinner';
    const mealAssignments = [
      { categoryId: breakfast, dishRole: 'main' },
      { categoryId: dinner, dishRole: 'side' },
    ];
    expect((await catalog.createFoodItem({ nameTa: 'இட்லி', mealAssignments })).ok).toBe(false);
    const saved = await catalog.createFoodItem({
      nameTa: 'பகிர்ந்த இட்லி', mealAssignments, imageRef: './images/food/idli.jpg',
    });
    expect(saved.ok).toBe(true);
    const product = saved.data!;
    const admin = await catalog.getCatalog({ includeInactive: true });
    expect(admin.items.filter((item) => item.nameTa === product.nameTa)).toHaveLength(1);
    const customer = await catalog.getCatalog();
    const choices = customer.items.filter((item) => item.nameTa === product.nameTa);
    expect(choices.map(({ categoryId, dishRole }) => ({ categoryId, dishRole }))).toEqual(mealAssignments);
    expect(new Set(choices.map((item) => item.id)).size).toBe(2);

    const oldId = 'item_sample_idli';
    expect((await catalog.updateFoodItem({ id: oldId, mealAssignments })).ok).toBe(true);
    const editedLegacy = (await catalog.getCatalog()).items.find((item) => item.id === oldId);
    expect(editedLegacy?.categoryId).toBe(breakfast);

    const dinnerChoice = choices.find((item) => item.categoryId === dinner)!;
    expect((await catalog.deleteCategory(breakfast)).ok).toBe(true);
    const remaining = await catalog.getCatalog();
    expect(remaining.items.filter((item) => item.nameTa === product.nameTa).map((item) => item.id)).toEqual([dinnerChoice.id]);
    expect(remaining.items.some((item) => item.id === oldId)).toBe(false);
    expect(remaining.items.some((item) => item.id === `${oldId}:${dinner}`)).toBe(true);
  });

});
