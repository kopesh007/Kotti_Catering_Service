import { requestTimeout } from './requestTimeout';
import { buildReferenceOrderSheet, escapeMarkup, ORDER_SHEET_LETTERHEAD } from './referenceOrderSheet';
import { TA } from '../i18n/ta';
import type { FoodCategory } from '../models/category';
import type { FoodItem } from '../models/foodItem';
import type { CateringOrder } from '../models/order';
import { defaultMediaRepository } from '../storage/mediaRepository';
import {
  formatTamilDate,
  formatTamilDateTime,
  groupOrderFoodByCategory,
} from './orderService';

const EXPORT_IMAGE_TIMEOUT_MS = 10_000;
const LETTERHEAD_TIMEOUT_MS = 30_000;
const EXPORT_PHOTO_CONCURRENCY = 6;
const EXPORT_THUMBNAIL_EDGE = 128;
// Ten pixels per millimetre, with the same A4 margins as the print stylesheet.
const A4_IMAGE = { width: 2100, height: 2970, x: 60, y: 100, contentWidth: 1980 };
let orderLetterhead: Promise<string> | undefined;

export function formatOrderListText(
  order: CateringOrder,
  categories: FoodCategory[],
  items: FoodItem[]
): string {
  const groups = groupOrderFoodByCategory(order, categories, items);
  const totalCount = groups.reduce((acc, g) => acc + g.items.length, 0);

  const lines: string[] = [
    TA.brand.name,
    TA.brand.role,
    TA.brand.tagline,
    '========================================',
    `${TA.summary.orderRefLabel} ${order.orderNumber}`,
    `${TA.summary.savedTimeLabel} ${formatTamilDateTime(order.updatedAt)}`,
    '',
    `[${TA.summary.customerSectionTitle}]`,
    `${TA.summary.customerNameField}: ${order.customer.customerName}`,
    `${TA.summary.phoneField}: ${order.customer.phoneNumber}`,
    `${TA.summary.ceremonyField}: ${order.customer.ceremonyType}`,
    `${TA.summary.dateField}: ${formatTamilDate(order.customer.eventDate)}`,
    `${TA.summary.locationField}: ${order.customer.eventLocation}`,
    `${TA.summary.notesField}: ${order.customer.additionalNotes || TA.summary.noNotesValue}`,
    '',
    `[${TA.summary.selectedFoodSectionTitle} — ${TA.summary.totalItemsLabel} ${totalCount}]`,
  ];

  if (groups.length === 0) {
    lines.push(TA.summary.noFoodSelectedInOrder);
  } else {
    for (const group of groups) {
      lines.push('');
      lines.push(`${group.categoryNameTa} (${group.items.length})`);
      group.items.forEach((item, index) => {
        lines.push(`  ${index + 1}. ${item.nameTa}`);
      });
    }
  }

  return lines.join('\n');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read blob'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export async function resolveImageToDataUrl(
  imageRef?: string,
  imageAssetId?: string,
  timeoutMs = EXPORT_IMAGE_TIMEOUT_MS,
): Promise<string | undefined> {
  if (typeof window === 'undefined' || typeof FileReader === 'undefined') {
    return imageRef;
  }

  try {
    if (!imageRef && imageAssetId) {
      const assetRes = await defaultMediaRepository.getAssetById(imageAssetId);
      if (assetRes.ok && assetRes.data) {
        if (assetRes.data.blob) {
          return await blobToDataUrl(assetRes.data.blob);
        }
        if (assetRes.data.url && assetRes.data.url.startsWith('data:')) {
          return assetRes.data.url;
        }
      }
    }

    if (imageRef && imageRef.startsWith('data:')) {
      return imageRef;
    }

    if (imageRef && typeof fetch === 'function') {
      const absoluteUrl = new URL(imageRef, window.location.href).href;
      const resp = await fetch(absoluteUrl, {
        signal: requestTimeout(timeoutMs),
      });
      if (resp.ok) {
        const blob = await resp.blob();
        return await blobToDataUrl(blob);
      }
    }
  } catch {
    // Fall back to imageRef if offline fetch/read fails
  }

  return imageRef;
}

function loadOrderLetterhead(): Promise<string> {
  orderLetterhead ??= resolveImageToDataUrl(ORDER_SHEET_LETTERHEAD, undefined, LETTERHEAD_TIMEOUT_MS)
    .then((image) => {
      if (!image?.startsWith('data:image/')) throw new Error('Could not load the order letterhead');
      return image;
    })
    .catch((error) => {
      orderLetterhead = undefined;
      throw error;
    });
  return orderLetterhead;
}

export async function printOrderList(): Promise<void> {
  const artwork = [...document.querySelectorAll<SVGImageElement>('.reference-order-sheet [data-sheet-letterhead]')];
  if (!artwork.length) throw new Error('Could not find the order sheet');
  const letterhead = await loadOrderLetterhead();
  await Promise.all(artwork.map(async (image) => {
    const previous = image.getAttribute('href') ?? ORDER_SHEET_LETTERHEAD;
    if (previous === letterhead) return;
    const timeout = requestTimeout(EXPORT_IMAGE_TIMEOUT_MS);
    try {
      await new Promise<void>((resolve, reject) => {
        image.addEventListener('load', () => resolve(), { once: true, signal: timeout });
        image.addEventListener('error', () => reject(new Error('Could not display the letterhead')), { once: true, signal: timeout });
        timeout.addEventListener('abort', () => reject(timeout.reason), { once: true });
        image.setAttribute('href', letterhead);
      });
    } catch (error) {
      image.setAttribute('href', previous);
      throw error;
    }
  }));
  if (artwork.every((image) => image.isConnected)) window.print();
}

export function buildPrintableOrderHtml(
  order: CateringOrder,
  categories: FoodCategory[],
  items: FoodItem[],
  resolvedImages: Record<string, string> = {},
  letterhead?: string,
): string {
  const sheet = buildReferenceOrderSheet(order, groupOrderFoodByCategory(order, categories, items), resolvedImages, letterhead);
  return `<!doctype html>
<html lang="ta">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeMarkup(order.orderNumber)} — ${escapeMarkup(TA.brand.name)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 16px; background: #edf3f8; }
    main { max-width: 895px; margin: auto; }
    main > svg { display: block; width: 100%; height: auto; box-shadow: 0 10px 24px #17355020; }
    @page { size: A4 portrait; margin: 10mm 6mm; }
    @media print {
      body { padding: 0; background: white; print-color-adjust: exact; }
      main { max-width: 198mm; }
      main > svg { box-shadow: none; break-inside: avoid; }
    }
  </style>
</head>
<body><main class="sheet">${sheet.markup}</main></body>
</html>`;
}

export function triggerFileDownload(fileName: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function resolveAllOrderImages(
  order: CateringOrder,
  categories: FoodCategory[],
  items: FoodItem[]
): Promise<{ letterhead: string; images: Record<string, string> }> {
  const groups = groupOrderFoodByCategory(order, categories, items);
  const letterhead = await loadOrderLetterhead();
  const resolvedImages: Record<string, string> = {};
  const sources = new Map<string, { imageRef?: string; imageAssetId?: string; ids: string[] }>();
  for (const { items: dishes } of groups) {
    for (const { id, imageRef, imageAssetId } of dishes) {
      const source = imageRef || imageAssetId;
      if (!source) continue;
      const entry = sources.get(source);
      if (entry) entry.ids.push(id);
      else sources.set(source, { imageRef, imageAssetId, ids: [id] });
    }
  }
  const photos = [...sources.values()];
  for (let index = 0; index < photos.length; index += EXPORT_PHOTO_CONCURRENCY) {
    await Promise.all(photos.slice(index, index + EXPORT_PHOTO_CONCURRENCY).map(async ({ imageRef, imageAssetId, ids }) => {
      const url = await resolveImageToDataUrl(imageRef, imageAssetId);
      if (!url) return;
      const thumbnail = await resizeOrderPhoto(url);
      for (const id of ids) resolvedImages[id] = thumbnail;
    }));
  }
  return { letterhead, images: resolvedImages };
}

async function resizeOrderPhoto(source: string): Promise<string> {
  if (!source.startsWith('data:image/') || typeof Image === 'undefined') return source;
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const edge = Math.max(image.naturalWidth, image.naturalHeight);
    if (edge <= EXPORT_THUMBNAIL_EDGE) return source;
    const scale = EXPORT_THUMBNAIL_EDGE / edge;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return source;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.88);
  } catch {
    return source;
  }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderOrderTemplatePngBlob(
  order: CateringOrder,
  categories: FoodCategory[],
  items: FoodItem[],
  resolvedImages: Record<string, string>,
  letterhead: string,
): Promise<Blob | null> {
  if (typeof document === 'undefined' || !letterhead.startsWith('data:image/')) return null;
  const embeddedImages = Object.fromEntries(Object.entries(resolvedImages)
    .filter(([, source]) => source.startsWith('data:image/')));
  const groups = groupOrderFoodByCategory(order, categories, items).map((group) => ({
    ...group,
    items: group.items.map((item) => ({ ...item, imageRef: undefined })),
  }));
  const sheet = buildReferenceOrderSheet(order, groups, embeddedImages, letterhead);
  const canvas = document.createElement('canvas');
  canvas.width = A4_IMAGE.width;
  canvas.height = A4_IMAGE.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const source = URL.createObjectURL(new Blob([sheet.markup], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = await loadHtmlImage(source);
    if (!image) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, A4_IMAGE.x, A4_IMAGE.y, A4_IMAGE.contentWidth, A4_IMAGE.contentWidth * sheet.height / sheet.width);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(source);
  }
}

function triggerBlobDownload(fileName: string, blob: Blob): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadOrderListHtml(
  order: CateringOrder,
  categories: FoodCategory[],
  items: FoodItem[]
): Promise<void> {
  const { images, letterhead } = await resolveAllOrderImages(order, categories, items);
  const html = buildPrintableOrderHtml(order, categories, items, images, letterhead);
  triggerFileDownload(`${order.orderNumber}-food-list.html`, html, 'text/html;charset=utf-8');
}

export async function shareOrderTemplate(
  order: CateringOrder,
  categories: FoodCategory[],
  items: FoodItem[]
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const { images, letterhead } = await resolveAllOrderImages(order, categories, items);
  const title = `${TA.brand.name} — ${order.orderNumber}`;

  const pngBlob = await renderOrderTemplatePngBlob(order, categories, items, images, letterhead);
  const fileName = pngBlob
    ? `${order.orderNumber}-food-list.png`
    : `${order.orderNumber}-food-list.html`;
  const fileBlob =
    pngBlob ??
    new Blob([buildPrintableOrderHtml(order, categories, items, images, letterhead)], {
      type: 'text/html;charset=utf-8',
    });
  const mimeType = pngBlob ? 'image/png' : 'text/html';

  if (typeof File !== 'undefined') {
    const shareFile = new File([fileBlob], fileName, { type: mimeType });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [shareFile] }))
    ) {
      try {
        await navigator.share({ title, files: [shareFile] });
        return 'shared';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'cancelled';
        }
      }
    }
  }

  triggerBlobDownload(fileName, fileBlob);
  return 'downloaded';
}
