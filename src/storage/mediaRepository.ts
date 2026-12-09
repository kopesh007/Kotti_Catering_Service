import { getLocalDbDriver } from '../db/createDatabase.ts';
import type { DbResult, LocalDbDriver } from '../db/dbDriver';
import { DB_STORES } from '../db/schema.ts';
import { createStableId, nowIsoString } from '../models/common.ts';
import type { MediaAsset } from '../models/mediaAsset';

/**
 * MediaRepository
 * ---------------
 * Dedicated local DB repository for image-heavy food photography.
 * Stores binary Blobs directly in IndexedDB (`media_assets` store) for user/admin uploads
 * and resolves Object URLs safely for UI rendering. In a future cloud setup, this
 * maps directly to S3 / Supabase Storage / Cloudinary.
 */
export class MediaRepository {
  private readonly objectUrlCache = new Map<string, string>();

  private readonly db: LocalDbDriver;

  constructor(db: LocalDbDriver = getLocalDbDriver()) {
    this.db = db;
  }

  async listAssets(): Promise<DbResult<MediaAsset[]>> {
    return this.db.getAll<MediaAsset>(DB_STORES.MEDIA_ASSETS);
  }

  async getAssetById(id: string): Promise<DbResult<MediaAsset | null>> {
    return this.db.getByKey<MediaAsset>(DB_STORES.MEDIA_ASSETS, id);
  }

  async saveImageBlob(file: Blob, fileName: string): Promise<DbResult<MediaAsset>> {
    return this.db.put(DB_STORES.MEDIA_ASSETS, createImageAsset(file, fileName));
  }

  async resolveDisplayUrl(assetId?: string): Promise<string | null> {
    if (!assetId) return null;
    const cached = this.objectUrlCache.get(assetId);
    if (cached) return cached;

    const res = await this.getAssetById(assetId);
    if (!res.ok || !res.data) return null;

    if (res.data.sourceType === 'seeded_path' && res.data.url) {
      return res.data.url;
    }

    if (res.data.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const objectUrl = URL.createObjectURL(res.data.blob);
      this.objectUrlCache.set(assetId, objectUrl);
      return objectUrl;
    }

    return null;
  }

  revokeCachedUrls(): void {
    if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
    for (const url of this.objectUrlCache.values()) {
      URL.revokeObjectURL(url);
    }
    this.objectUrlCache.clear();
  }
}

export function createImageAsset(file: Blob, fileName: string): MediaAsset {
  const now = nowIsoString();
  return {
    id: createStableId('media'),
    fileName,
    mimeType: file.type || 'image/jpeg',
    sourceType: 'blob',
    blob: file,
    byteSize: file.size,
    createdAt: now,
    updatedAt: now,
  };
}

export const defaultMediaRepository = new MediaRepository();
