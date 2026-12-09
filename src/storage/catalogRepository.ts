import { createImageAsset } from './mediaRepository.ts';
import { TA } from '../i18n/ta.ts';
import { getDishGroups } from '../services/dishGroups.ts';
import { foodItemsForMeals, getFoodMealAssignments } from '../services/mealAssignments.ts';
import { SAMPLE_FOOD_CATEGORIES, SAMPLE_FOOD_ITEMS } from '../data/sampleCatalog.ts';
import { getLocalDbDriver } from '../db/createDatabase.ts';
import type { DbMutation, DbResult, LocalDbDriver } from '../db/dbDriver';
import { DB_STORES } from '../db/schema.ts';
import type {
  CreateFoodCategoryInput,
  FoodCategory,
  UpdateFoodCategoryInput,
} from '../models/category';
import { createStableId, nowIsoString, type EntityId } from '../models/common.ts';
import type {
  CreateFoodItemInput,
  FoodItem,
  FoodMealAssignment,
  UpdateFoodItemInput,
} from '../models/foodItem';

export interface CatalogSnapshot {
  version?: number;
  categories: FoodCategory[];
  items: FoodItem[];
  isSampleOnly: boolean;
}

export interface GetCatalogOptions {
  includeInactive?: boolean;
}

interface MetaRecord {
  key: string;
  value: unknown;
}

/**
 * CatalogRepository (Local IndexedDB-backed)
 * ------------------------------------------
 * Reads and persists food categories & food items in the local DB
 * (`categories` & `food_items` stores). User Portal reads active/available records;
 * Admin Portal reads all records and performs create, update, and delete operations.
 */
export class CatalogRepository {
  private readonly db: LocalDbDriver;

  constructor(db: LocalDbDriver = getLocalDbDriver()) {
    this.db = db;
  }

  getSyncSampleCatalog(): CatalogSnapshot {
    return {
      categories: [...SAMPLE_FOOD_CATEGORIES]
        .filter((c) => c.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
      items: [...SAMPLE_FOOD_ITEMS]
        .filter((i) => i.isAvailable)
        .sort((a, b) => a.sortOrder - b.sortOrder),
      isSampleOnly: true,
    };
  }

  async getCatalog(options: GetCatalogOptions = {}): Promise<CatalogSnapshot> {
    const includeInactive = options.includeInactive ?? false;
    const [catRes, itemRes, seededMeta] = await Promise.all([
      this.db.getAll<FoodCategory>(DB_STORES.CATEGORIES),
      this.db.getAll<FoodItem>(DB_STORES.FOOD_ITEMS),
      this.db.getByKey<MetaRecord>(DB_STORES.SYSTEM_META, 'catalog_seeded_v1'),
    ]);

    const failedRead = [catRes, itemRes, seededMeta].find((result) => !result.ok);
    if (failedRead) throw new Error(failedRead.errorMessage ?? TA.home.storageUnavailable);
    const isSeeded = Boolean(seededMeta.data?.value);
    const rawCats = catRes.data?.length || isSeeded ? catRes.data ?? [] : SAMPLE_FOOD_CATEGORIES;
    const rawItems = itemRes.data?.length || isSeeded ? itemRes.data ?? [] : SAMPLE_FOOD_ITEMS;

    const categories = [...rawCats]
      .filter((cat) => (includeInactive ? true : cat.isActive))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.nameTa.localeCompare(b.nameTa));

    const items = (includeInactive ? [...rawItems] : foodItemsForMeals(rawItems, categories))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.nameTa.localeCompare(b.nameTa));

    const isSampleOnly =
      categories.length > 0 &&
      categories.every((c) => c.isSample) &&
      items.every((i) => i.isSample);

    return {
      categories,
      items,
      isSampleOnly,
    };
  }

  async createCategory(input: CreateFoodCategoryInput, existingId?: EntityId): Promise<DbResult<FoodCategory>> {
    const existingRes = await this.db.getAll<FoodCategory>(DB_STORES.CATEGORIES);
    if (!existingRes.ok) return { ok: false, errorCode: existingRes.errorCode, errorMessage: existingRes.errorMessage };
    const lastSortOrder = (existingRes.data ?? []).reduce((latest, item) => Math.max(latest, item.sortOrder), 0);
    const now = nowIsoString();

    const category: FoodCategory = {
      id: existingId ?? createStableId('cat'),
      nameTa: input.nameTa.trim(),
      nameEn: input.nameEn?.trim() || undefined,
      descriptionTa: input.descriptionTa?.trim() || undefined,
      coverImageId: input.coverImageId,
      coverImageRef: input.coverImageRef,
      dishGroups: input.dishGroups,
      showDishGroups: input.showDishGroups,
      sortOrder: input.sortOrder ?? lastSortOrder + 1,
      isActive: input.isActive ?? true,
      isSample: false,
      createdAt: now,
      updatedAt: now,
    };

    const res = await this.db.put(DB_STORES.CATEGORIES, category);
    if (res.ok) {
      await this.markCatalogSeeded();
    }
    return res;
  }

  async updateCategory(input: UpdateFoodCategoryInput): Promise<DbResult<FoodCategory>> {
    const existingRes = await this.db.getByKey<FoodCategory>(DB_STORES.CATEGORIES, input.id);
    if (!existingRes.ok) {
      return { ok: false, errorCode: existingRes.errorCode, errorMessage: existingRes.errorMessage };
    }
    if (!existingRes.data) {
      return { ok: false, errorCode: 'NOT_FOUND', errorMessage: 'Category not found' };
    }

    const current = existingRes.data;
    if (input.dishGroups) {
      const groups = input.dishGroups.map((group) => ({ ...group, nameTa: group.nameTa.trim(), nameEn: group.nameEn?.trim() || undefined }));
      if (groups.some((group) => !group.id || !group.nameTa) ||
          new Set(groups.map((group) => group.id)).size !== groups.length ||
          new Set(groups.map((group) => group.nameTa.toLocaleLowerCase('ta'))).size !== groups.length) {
        return { ok: false, errorMessage: TA.admin.catalog.groupNameError };
      }
      const items = await this.db.getAll<FoodItem>(DB_STORES.FOOD_ITEMS);
      if (!items.ok) return { ok: false, errorMessage: items.errorMessage };
      if (items.data?.some((item) => getFoodMealAssignments(item).some((assignment) =>
          assignment.categoryId === current.id && !groups.some((group) => group.id === assignment.dishRole)))) {
        return { ok: false, errorMessage: TA.admin.catalog.groupInUse };
      }
      input = { ...input, dishGroups: groups };
    }
    const updated: FoodCategory = {
      ...current,
      dishGroups: input.dishGroups ?? current.dishGroups,
      showDishGroups: input.showDishGroups ?? current.showDishGroups,
      nameTa: input.nameTa !== undefined ? input.nameTa.trim() : current.nameTa,
      nameEn: input.nameEn === undefined ? current.nameEn : input.nameEn.trim() || undefined,
      descriptionTa:
        input.descriptionTa !== undefined
          ? input.descriptionTa.trim() || undefined
          : current.descriptionTa,
      coverImageId: input.coverImageId !== undefined ? input.coverImageId : current.coverImageId,
      coverImageRef: input.coverImageRef ?? current.coverImageRef,
      sortOrder: input.sortOrder !== undefined ? input.sortOrder : current.sortOrder,
      isActive: input.isActive !== undefined ? input.isActive : current.isActive,
      isSample: false,
      updatedAt: nowIsoString(),
    };

    return this.db.put(DB_STORES.CATEGORIES, updated);
  }

  async deleteCategory(
    categoryId: EntityId
  ): Promise<DbResult<{ deletedCategory: boolean; deletedItemsCount: number }>> {
    const itemsRes = await this.db.getAll<FoodItem>(DB_STORES.FOOD_ITEMS);
    if (!itemsRes.ok) {
      return { ok: false, errorCode: itemsRes.errorCode, errorMessage: itemsRes.errorMessage };
    }

    const mutations: DbMutation[] = [];
    let deletedItemsCount = 0;
    for (const item of itemsRes.data ?? []) {
      const assignments = getFoodMealAssignments(item);
      const remaining = assignments.filter((assignment) => assignment.categoryId !== categoryId);
      if (remaining.length === assignments.length) continue;
      if (!remaining.length) {
        mutations.push({ type: 'delete', store: DB_STORES.FOOD_ITEMS, key: item.id });
        deletedItemsCount += 1;
      } else {
        mutations.push({
          type: 'put',
          store: DB_STORES.FOOD_ITEMS,
          value: { ...item, ...remaining[0], mealAssignments: remaining, updatedAt: nowIsoString() },
        });
      }
    }
    mutations.push({ type: 'delete', store: DB_STORES.CATEGORIES, key: categoryId });
    const result = await this.db.applyBatch(mutations);
    if (!result.ok) {
      return { ok: false, errorCode: result.errorCode, errorMessage: result.errorMessage };
    }

    await this.markCatalogSeeded();
    return {
      ok: true,
      data: {
        deletedCategory: true,
        deletedItemsCount,
      },
    };
  }

  async createFoodItem(input: CreateFoodItemInput, existingId?: EntityId): Promise<DbResult<FoodItem>> {
    if (!input.nameTa.trim()) return { ok: false, errorMessage: TA.admin.itemManager.nameRequiredError };
    if (input.photo && (!input.photo.type.startsWith('image/') || !input.photo.size)) {
      return { ok: false, errorMessage: TA.admin.itemManager.imageUploadFailedError };
    }
    if (!input.photo && !input.imageAssetId && !input.imageRef?.trim()) {
      return { ok: false, errorMessage: TA.admin.itemManager.photoRequiredError };
    }
    const assignments = await this.validateAssignments(input.mealAssignments ??
      (input.categoryId ? [{ categoryId: input.categoryId, dishRole: input.dishRole }] : []));
    if (!assignments.ok || !assignments.data) {
      return { ok: false, errorCode: assignments.errorCode, errorMessage: assignments.errorMessage };
    }
    const existingRes = await this.db.getAll<FoodItem>(DB_STORES.FOOD_ITEMS);
    if (!existingRes.ok) return { ok: false, errorCode: existingRes.errorCode, errorMessage: existingRes.errorMessage };
    const sortOrder = (existingRes.data ?? []).reduce((latest, item) => Math.max(latest, item.sortOrder), 0) + 1;
    const now = nowIsoString();

    const asset = input.photo && createImageAsset(input.photo, input.photo.name);
    const item: FoodItem = {
      id: existingId ?? createStableId('item'),
      ...assignments.data[0],
      mealAssignments: input.mealAssignments ? assignments.data : undefined,
      nameTa: input.nameTa.trim(),
      descriptionTa: input.descriptionTa?.trim() || undefined,
      imageAssetId: asset?.id ?? input.imageAssetId,
      imageRef: asset ? undefined : input.imageRef?.trim() || undefined,
      sortOrder: input.sortOrder ?? sortOrder,
      isAvailable: input.isAvailable ?? true,
      isSample: false,
      createdAt: now,
      updatedAt: now,
    };

    return this.saveFoodItem(item, asset);
  }

  async updateFoodItem(input: UpdateFoodItemInput): Promise<DbResult<FoodItem>> {
    const existingRes = await this.db.getByKey<FoodItem>(DB_STORES.FOOD_ITEMS, input.id);
    if (!existingRes.ok) {
      return { ok: false, errorCode: existingRes.errorCode, errorMessage: existingRes.errorMessage };
    }
    if (!existingRes.data) {
      return { ok: false, errorCode: 'NOT_FOUND', errorMessage: 'Food item not found' };
    }

    if (input.nameTa !== undefined && !input.nameTa.trim()) {
      return { ok: false, errorMessage: TA.admin.itemManager.nameRequiredError };
    }
    if (input.photo && (!input.photo.type.startsWith('image/') || !input.photo.size)) {
      return { ok: false, errorMessage: TA.admin.itemManager.imageUploadFailedError };
    }

    const current = existingRes.data;
    const existingAssignments = getFoodMealAssignments(current);
    const requested = input.mealAssignments ?? (
      input.categoryId !== undefined || input.dishRole !== undefined
        ? [{ categoryId: input.categoryId ?? current.categoryId, dishRole: input.dishRole ?? current.dishRole },
          ...existingAssignments.slice(1)]
        : existingAssignments
    );
    const assignments = await this.validateAssignments(requested);
    if (!assignments.ok || !assignments.data) {
      return { ok: false, errorCode: assignments.errorCode, errorMessage: assignments.errorMessage };
    }
    const asset = input.photo && createImageAsset(input.photo, input.photo.name);
    const imageAssetId = asset?.id ?? (input.imageAssetId === undefined ? current.imageAssetId : input.imageAssetId ?? undefined);
    const imageRef = asset ? undefined : (input.imageRef === undefined ? current.imageRef : input.imageRef?.trim() || undefined);
    if (!imageAssetId && !imageRef) {
      return { ok: false, errorMessage: TA.admin.itemManager.photoRequiredError };
    }
    const hasAssignments = Boolean(input.mealAssignments || current.mealAssignments);
    const updated: FoodItem = {
      ...current,
      ...assignments.data[0],
      mealAssignments: hasAssignments ? assignments.data : undefined,
      legacyCategoryId: current.mealAssignments ? current.legacyCategoryId : hasAssignments ? current.categoryId : undefined,
      nameTa: input.nameTa !== undefined ? input.nameTa.trim() : current.nameTa,
      descriptionTa:
        input.descriptionTa !== undefined
          ? input.descriptionTa.trim() || undefined
          : current.descriptionTa,
      imageAssetId,
      imageRef,
      sortOrder: input.sortOrder !== undefined ? input.sortOrder : current.sortOrder,
      isAvailable: input.isAvailable !== undefined ? input.isAvailable : current.isAvailable,
      isSample: false,
      updatedAt: nowIsoString(),
    };

    return this.saveFoodItem(updated, asset);
  }

  async deleteFoodItem(itemId: EntityId): Promise<DbResult<void>> {
    const res = await this.db.delete(DB_STORES.FOOD_ITEMS, itemId);
    if (res.ok) {
      await this.markCatalogSeeded();
    }
    return res;
  }

  private async saveFoodItem(item: FoodItem, asset?: ReturnType<typeof createImageAsset>): Promise<DbResult<FoodItem>> {
    const mutations: DbMutation[] = [
      { type: 'put', store: DB_STORES.FOOD_ITEMS, value: item },
      { type: 'put', store: DB_STORES.SYSTEM_META, value: { key: 'catalog_seeded_v1', value: true } },
    ];
    if (asset) mutations.push({ type: 'add', store: DB_STORES.MEDIA_ASSETS, value: asset });
    const result = await this.db.applyBatch(mutations);
    return result.ok
      ? { ok: true, data: item }
      : { ok: false, errorCode: result.errorCode, errorMessage: result.errorMessage };
  }

  private async validateAssignments(
    assignments: { categoryId: EntityId; dishRole?: EntityId }[],
  ): Promise<DbResult<FoodMealAssignment[]>> {
    if (!assignments.length || new Set(assignments.map((entry) => entry.categoryId)).size !== assignments.length) {
      return { ok: false, errorMessage: TA.admin.itemManager.categoryRequiredError };
    }

    const result = await this.db.getAll<FoodCategory>(DB_STORES.CATEGORIES);
    if (!result.ok) return { ok: false, errorCode: result.errorCode, errorMessage: result.errorMessage };
    const meals = new Map(result.data?.map((meal) => [meal.id, meal]));
    const selected: FoodMealAssignment[] = [];
    for (const assignment of assignments) {
      const meal = meals.get(assignment.categoryId);
      if (!meal) return { ok: false, errorMessage: TA.admin.itemManager.categoryRequiredError };
      const groups = getDishGroups(meal);
      const role = assignment.dishRole ?? groups[0]?.id;
      if (!role || !groups.some((group) => group.id === role)) {
        return { ok: false, errorMessage: TA.admin.catalog.groupRequired };
      }
      selected.push({ categoryId: meal.id, dishRole: role });
    }
    return { ok: true, data: selected };
  }

  private async markCatalogSeeded(): Promise<void> {
    await this.db.put(DB_STORES.SYSTEM_META, {
      key: 'catalog_seeded_v1',
      value: true,
    });
  }
}

export const defaultCatalogRepository = new CatalogRepository();
