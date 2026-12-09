import type { EntityId, Timestamped } from './common';

export type MediaSourceType = 'seeded_path' | 'blob';

export interface MediaAsset extends Timestamped {
  id: EntityId;
  fileName: string;
  mimeType: string;
  sourceType: MediaSourceType;
  /** Relative web path for seeded local images (e.g. './images/food/idli.jpg') or future cloud CDN URL */
  url?: string;
  /** Binary image stored directly in IndexedDB for user/admin-uploaded food photos */
  blob?: Blob;
  byteSize?: number;
}
