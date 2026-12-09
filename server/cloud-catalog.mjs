import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { SAMPLE_FOOD_CATEGORIES, SAMPLE_FOOD_ITEMS, SAMPLE_MEDIA_ASSETS } from '../src/data/sampleCatalog.ts';
import { MemoryDbDriver } from '../src/db/memoryDbDriver.ts';
import { DB_STORES } from '../src/db/schema.ts';
import { getDishGroups } from '../src/services/dishGroups.ts';
import { CatalogRepository } from '../src/storage/catalogRepository.ts';
import { cloudCollection } from './cloud-store.mjs';
import { getCloudinaryClient } from './cloudinary.mjs';

const id = z.string().regex(/^[a-zA-Z0-9_:-]{1,160}$/);
const name = z.string().trim().min(1).max(120);
const description = z.string().trim().max(600);
const assignment = z.object({ categoryId: id, dishRole: id });
const meal = z.object({
  nameTa: name, nameEn: name.optional(), descriptionTa: description.optional(),
  isActive: z.boolean().optional(), showDishGroups: z.boolean().optional(),
  dishGroups: z.array(z.object({ id, nameTa: name, nameEn: name.optional() })).max(40).optional(),
});
const food = z.object({
  nameTa: name, descriptionTa: description.optional(), isAvailable: z.boolean().optional(),
  mealAssignments: z.array(assignment).min(1).max(32),
});
const command = z.discriminatedUnion('operation', [
  z.object({ operation: z.literal('createCategory'), input: meal }),
  z.object({ operation: z.literal('updateCategory'), input: meal.partial().extend({ id, photoGroupId: id.optional() }) }),
  z.object({ operation: z.literal('deleteCategory'), input: id }),
  z.object({ operation: z.literal('createFoodItem'), input: food }),
  z.object({ operation: z.literal('updateFoodItem'), input: food.partial().extend({ id }) }),
  z.object({ operation: z.literal('deleteFoodItem'), input: id }),
  z.object({ operation: z.literal('importCategory'), input: meal.extend({ id }) }),
  z.object({ operation: z.literal('importFoodItem'), input: food.extend({ id }) }),
]).and(z.object({ expectedVersion: z.number().int().nonnegative().optional() }));

export async function loadCatalog() {
  const collection = cloudCollection('catalog');
  const existing = await collection.findOne({ _id: 'catalog' });
  if (existing) return existing;

  const items = SAMPLE_FOOD_ITEMS.map((item) => {
    const image = SAMPLE_MEDIA_ASSETS.find((entry) => entry.id === item.imageAssetId);
    return { ...item, imageRef: item.imageRef ?? image?.url };
  });
  const seed = { _id: 'catalog', version: 0, categories: SAMPLE_FOOD_CATEGORIES, items };
  try {
    await collection.insertOne(seed);
    return seed;
  } catch (error) {
    if (error?.code !== 11000) throw error;
    return collection.findOne({ _id: 'catalog' });
  }
}

async function loadRepository(catalog) {
  const driver = new MemoryDbDriver();
  await driver.putMany(DB_STORES.CATEGORIES, catalog.categories);
  await driver.putMany(DB_STORES.FOOD_ITEMS, catalog.items);
  await driver.put(DB_STORES.SYSTEM_META, { key: 'catalog_seeded_v1', value: true });
  return new CatalogRepository(driver);
}

export async function publicCatalog(includeInactive = false) {
  const catalog = await loadCatalog();
  if (!catalog) throw new Error('Catalog unavailable.');
  const repo = await loadRepository(catalog);
  const snapshot = await repo.getCatalog({ includeInactive });
  return includeInactive ? { ...snapshot, version: catalog.version } : snapshot;
}

async function uploadPhoto(cloudinary, file, publicId) {
  const bytes = Buffer.from(await file.arrayBuffer());
  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream({
      public_id: publicId,
      resource_type: 'image',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
      overwrite: false,
      timeout: 10_000,
    }, (error, image) => error ? reject(error) : resolve(image));
    upload.end(bytes);
  });
}

export async function mutateCatalog(rawCommand, file) {
  const parsed = command.safeParse(rawCommand);
  if (!parsed.success) return { status: 400, body: { ok: false } };
  const { operation, input, expectedVersion } = parsed.data;
  const isFood = operation === 'createFoodItem' || operation === 'updateFoodItem' || operation === 'importFoodItem';
  const isMeal = operation === 'createCategory' || operation === 'updateCategory' || operation === 'importCategory';
  const canUpload = isFood || operation === 'createCategory' || operation === 'updateCategory';
  const photoGroupId = operation === 'updateCategory' ? input.photoGroupId : undefined;
  if (photoGroupId && (!file || !input.dishGroups?.some((group) => group.id === photoGroupId))) {
    return { status: 400, body: { ok: false } };
  }
  if (file && (!canUpload || file.size < 1 || file.size > 3_000_000 ||
      !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type))) {
    return { status: 400, body: { ok: false } };
  }
  const catalog = await loadCatalog();
  if (!catalog) throw new Error('Catalog unavailable.');
  if (expectedVersion !== undefined && expectedVersion !== catalog.version) {
    return { status: 409, body: { ok: false, errorCode: 'CONFLICT' } };
  }
  const currentCategory = isMeal ? catalog.categories.find(({ id }) => id === input.id) : undefined;
  const currentFood = operation === 'importFoodItem' ? catalog.items.find(({ id }) => id === input.id) : null;
  if ((operation === 'importCategory' && currentCategory && !currentCategory.isSample) || (currentFood && !currentFood.isSample)) {
    return { status: 200, body: { ok: true } };
  }
  if (operation === 'importFoodItem' && !file) return { status: 400, body: { ok: false } };

  const repo = await loadRepository(catalog);
  const cloudinary = file ? getCloudinaryClient() : null;
  const photoId = cloudinary ? `kotti-${isFood ? 'food' : photoGroupId ? 'dish-group' : 'meal'}-${randomUUID()}` : null;
  let discardPhoto = Boolean(photoId);

  try {
    let value = input;
    if (isMeal && input.dishGroups) {
      const currentGroups = new Map(getDishGroups(currentCategory).map((group) => [group.id, group]));
      value = {
        ...input,
        dishGroups: input.dishGroups.map((group) => ({ ...group, imageRef: currentGroups.get(group.id)?.imageRef })),
      };
    }
    if (cloudinary && photoId) {
      const image = await uploadPhoto(cloudinary, file, photoId);
      const url = new URL(image.secure_url);
      if (url.origin !== 'https://res.cloudinary.com' ||
          !url.pathname.startsWith(`/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`)) {
        throw new Error('Unexpected photo delivery URL.');
      }
      if (photoGroupId) {
        value = { ...value, dishGroups: value.dishGroups.map((group) =>
          group.id === photoGroupId ? { ...group, imageRef: url.href } : group) };
      } else {
        value = isMeal ? { ...value, coverImageRef: url.href } : { ...input, imageRef: url.href, imageAssetId: null };
      }
    }
    const changed = operation === 'importCategory'
      ? await (currentCategory ? repo.updateCategory(value) : repo.createCategory(value, input.id))
      : operation === 'importFoodItem'
        ? await (currentFood ? repo.updateFoodItem(value) : repo.createFoodItem(value, input.id))
        : await repo[operation](value);
    if (!changed.ok) return { status: changed.errorCode === 'NOT_FOUND' ? 404 : 400, body: changed };
    const snapshot = await repo.getCatalog({ includeInactive: true });
    if (snapshot.categories.length > 120 || snapshot.items.length > 2500) {
      return { status: 400, body: { ok: false } };
    }

    // Once the write is attempted, a lost response cannot prove rollback.
    // Keep the photo if the database outcome is ambiguous.
    discardPhoto = false;
    const saved = await cloudCollection('catalog').updateOne({ _id: 'catalog', version: catalog.version }, {
      $set: { categories: snapshot.categories, items: snapshot.items },
      $inc: { version: 1 },
    });
    discardPhoto = saved.matchedCount === 0;
    return discardPhoto
      ? { status: 409, body: { ok: false, errorCode: 'CONFLICT' } }
      : { status: 200, body: changed };
  } finally {
    if (cloudinary && photoId && discardPhoto) {
      try { await cloudinary.uploader.destroy(photoId, { resource_type: 'image', timeout: 5_000 }); }
      catch { console.error('Uncommitted catalog photo cleanup failed.', photoId); }
    }
  }
}
