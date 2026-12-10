import { TA } from '../i18n/ta';
import type { DbResult } from '../db/dbDriver';

const uploadTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const convertibleTypes = ['image/avif', 'image/heic', 'image/heif'];
const maxUploadBytes = 3_000_000;
const maxPhotoEdge = 1600;

export const CATALOG_PHOTO_ACCEPT = [...uploadTypes, ...convertibleTypes, '.heic', '.heif'].join(',');

export async function prepareCatalogPhoto(file: File): Promise<DbResult<File>> {
  const inferredType = file.name.match(/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i)?.[1].toLowerCase();
  const mimeType = file.type || (inferredType ? `image/${inferredType === 'jpg' ? 'jpeg' : inferredType}` : '');
  const supported = uploadTypes.includes(mimeType);
  const convertible = convertibleTypes.includes(mimeType);
  if (!file.size || (!supported && !convertible)) {
    return { ok: false, errorMessage: TA.admin.itemManager.imageUploadFailedError };
  }
  if (supported && file.size <= maxUploadBytes) {
    const upload = mimeType === file.type ? file : new File([file], file.name, { type: mimeType });
    return { ok: true, data: upload };
  }

  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, maxPhotoEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return { ok: false, errorMessage: TA.admin.itemManager.imageUploadFailedError };
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!jpeg || jpeg.size > maxUploadBytes) return { ok: false, errorMessage: TA.admin.itemManager.cloudPhotoSize };
    return { ok: true, data: new File([jpeg], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) };
  } catch {
    return { ok: false, errorMessage: TA.admin.itemManager.imageUploadFailedError };
  } finally {
    URL.revokeObjectURL(source);
  }
}
