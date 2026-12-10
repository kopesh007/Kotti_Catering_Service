import { getLocalDbDriver } from '../db/createDatabase';
import type { DbResult, LocalDbDriver } from '../db/dbDriver';
import { TA } from '../i18n/ta';
import type { CreateFoodCategoryInput, FoodCategory, UpdateFoodCategoryInput } from '../models/category';
import type { CreateFoodItemInput, FoodItem, UpdateFoodItemInput } from '../models/foodItem';
import { prepareCatalogPhoto } from '../services/catalogPhoto';
import { cloudRequest } from '../services/cloudApi';
import { getFoodMealAssignments } from '../services/mealAssignments';
import { MediaRepository } from './mediaRepository';
import { CatalogRepository, type CatalogSnapshot, type GetCatalogOptions } from './catalogRepository';

export class CloudCatalogRepository extends CatalogRepository {
  constructor(private readonly local: LocalDbDriver = getLocalDbDriver()) {
    super(local);
  }

  override async getCatalog(options: GetCatalogOptions = {}): Promise<CatalogSnapshot> {
    try {
      const result = await cloudRequest(options.includeInactive ? 'admin-catalog' : 'catalog');
      if (result.ok) return await result.json();
    } catch {
      // The catalog is only available through the cloud.
    }
    throw new Error(TA.cloud.serviceUnavailable);
  }

  override createCategory({ photo, ...input }: CreateFoodCategoryInput) {
    return this.mutate<FoodCategory>('createCategory', input, photo);
  }

  override updateCategory({ photo, ...input }: UpdateFoodCategoryInput, expectedVersion?: number) {
    return this.mutate<FoodCategory>('updateCategory', input, photo, expectedVersion);
  }

  override deleteCategory(id: string, expectedVersion?: number) {
    return this.mutate<{ deletedCategory: boolean; deletedItemsCount: number }>('deleteCategory', id, undefined, expectedVersion);
  }

  override createFoodItem({ photo, ...input }: CreateFoodItemInput) {
    return this.mutate<FoodItem>('createFoodItem', input, photo);
  }

  override updateFoodItem({ photo, ...input }: UpdateFoodItemInput, expectedVersion?: number) {
    return this.mutate<FoodItem>('updateFoodItem', input, photo, expectedVersion);
  }

  override deleteFoodItem(id: string, expectedVersion?: number) {
    return this.mutate<void>('deleteFoodItem', id, undefined, expectedVersion);
  }

  async hasLocalMenuChanges(): Promise<boolean> {
    const [local, cloud] = await Promise.all([
      super.getCatalog({ includeInactive: true }), this.getCatalog({ includeInactive: true }),
    ]);
    const published = new Set([...cloud.categories, ...cloud.items].filter((entry) => !entry.isSample).map(({ id }) => id));
    return [...local.categories, ...local.items].some((entry) => !entry.isSample && !published.has(entry.id));
  }

  async importLocalMenu(): Promise<{ uploaded: number; failed: number }> {
    const [local, cloud] = await Promise.all([
      super.getCatalog({ includeInactive: true }), this.getCatalog({ includeInactive: true }),
    ]);
    const cloudCategoryIds = new Set(cloud.categories.filter((entry) => !entry.isSample).map(({ id }) => id));
    const cloudFoodIds = new Set(cloud.items.filter((entry) => !entry.isSample).map(({ id }) => id));
    let failed = 0;
    let uploaded = 0;

    for (const category of local.categories) {
      if (category.isSample || cloudCategoryIds.has(category.id)) continue;
      const result = await this.mutate('importCategory', category);
      if (!result.ok) failed += 1;
    }
    const media = new MediaRepository(this.local);
    for (const item of local.items) {
      if (item.isSample || cloudFoodIds.has(item.id)) continue;
      try {
        const stored = item.imageAssetId ? (await media.getAssetById(item.imageAssetId)).data : undefined;
        let blob = stored?.blob;
        const path = stored?.url ?? item.imageRef;
        if (!blob && path?.startsWith('./images/') && !path.includes('..')) {
          const response = await fetch(path);
          if (response.ok) blob = await response.blob();
        }
        if (!blob) {
          failed += 1;
          continue;
        }
        const file = new File([blob], stored?.fileName ?? 'food-photo', { type: blob.type });
        const result = await this.mutate('importFoodItem', { ...item, mealAssignments: getFoodMealAssignments(item) }, file);
        if (result.ok) uploaded += 1;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
    return { uploaded, failed };
  }

  private async mutate<T>(operation: string, input: unknown, photo?: File, expectedVersion?: number): Promise<DbResult<T>> {
    const form = new FormData();
    form.append('command', JSON.stringify({ operation, input, expectedVersion }));

    try {
      if (photo) {
        const prepared = await prepareCatalogPhoto(photo);
        if (!prepared.ok || !prepared.data) return { ok: false, errorMessage: prepared.errorMessage };
        form.append('photo', prepared.data);
      }
      const response = await cloudRequest('admin-catalog', { method: 'POST', body: form });
      if (response.status === 401) return { ok: false, errorMessage: TA.admin.loginTitle };
      if (response.status === 409) return { ok: false, errorCode: 'CONFLICT', errorMessage: TA.cloud.adminCatalogConflict };
      if (response.status === 413) return { ok: false, errorMessage: TA.admin.itemManager.cloudPhotoSize };
      if (response.status >= 500) return { ok: false, errorMessage: TA.cloud.serviceUnavailable };
      const result: DbResult<T> = await response.json();
      return result.ok ? result : { ...result, errorMessage: result.errorMessage ?? TA.cloud.serviceUnavailable };
    } catch {
      return { ok: false, errorMessage: TA.cloud.serviceUnavailable };
    }
  }
}
