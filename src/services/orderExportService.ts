import { requestTimeout } from './requestTimeout';
import { buildReferenceOrderSheet, escapeMarkup, ORDER_SHEET_LOGO, ORDER_SHEET_LOGO_KEY } from './referenceOrderSheet';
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
  imageAssetId?: string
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
        signal: requestTimeout(EXPORT_IMAGE_TIMEOUT_MS),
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

export function buildPrintableOrderHtml(
  order: CateringOrder,
  categories: FoodCategory[],
  items: FoodItem[],
  resolvedImages: Record<string, string> = {}
): string {
  const sheet = buildReferenceOrderSheet(order, groupOrderFoodByCategory(order, categories, items), resolvedImages);
  return `<!doctype html>
<html lang="ta">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeMarkup(order.orderNumber)} — ${escapeMarkup(TA.brand.name)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 16px; background: #edf3f8; }
    main { max-width: 960px; margin: auto; box-shadow: 0 10px 24px #17355020; }
    svg { display: block; width: 100%; height: auto; }
    @page { size: A4 portrait; margin: 9mm; }
    @media print {
      body { padding: 0; background: white; print-color-adjust: exact; }
      main { width: min(100%, calc(277mm * ${sheet.width / sheet.height})); box-shadow: none; break-inside: avoid; }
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
): Promise<Record<string, string>> {
  const groups = groupOrderFoodByCategory(order, categories, items);
  const resolvedImages: Record<string, string> = {};

  const logoDataUrl = await resolveImageToDataUrl(ORDER_SHEET_LOGO);
  if (logoDataUrl) resolvedImages[ORDER_SHEET_LOGO_KEY] = logoDataUrl;

  const allGroupedItems = groups.flatMap((g) => g.items);
  await Promise.all(
    allGroupedItems.map(async (item) => {
      const dataUrl = await resolveImageToDataUrl(item.imageRef, item.imageAssetId);
      if (dataUrl) {
        resolvedImages[item.id] = dataUrl;
      }
    })
  );

  return resolvedImages;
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
  resolvedImages: Record<string, string>
): Promise<Blob | null> {
  if (typeof document === 'undefined' || !resolvedImages[ORDER_SHEET_LOGO_KEY]?.startsWith('data:image/')) return null;
  const sheet = buildReferenceOrderSheet(order, groupOrderFoodByCategory(order, categories, items), resolvedImages);
  const canvas = document.createElement('canvas');
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const source = URL.createObjectURL(new Blob([sheet.markup], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = await loadHtmlImage(source);
    if (!image) return null;
    ctx.drawImage(image, 0, 0);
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
  const resolvedImages = await resolveAllOrderImages(order, categories, items);
  const html = buildPrintableOrderHtml(order, categories, items, resolvedImages);
  triggerFileDownload(`${order.orderNumber}-food-list.html`, html, 'text/html;charset=utf-8');
}

export async function shareOrderTemplate(
  order: CateringOrder,
  categories: FoodCategory[],
  items: FoodItem[]
): Promise<'shared' | 'downloaded' | 'failed'> {
  const resolvedImages = await resolveAllOrderImages(order, categories, items);
  const title = `${TA.brand.name} — ${order.orderNumber}`;

  const pngBlob = await renderOrderTemplatePngBlob(order, categories, items, resolvedImages);
  const fileName = pngBlob
    ? `${order.orderNumber}-food-list.png`
    : `${order.orderNumber}-food-list.html`;
  const fileBlob =
    pngBlob ??
    new Blob([buildPrintableOrderHtml(order, categories, items, resolvedImages)], {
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
          return 'failed';
        }
      }
    }
  }

  triggerBlobDownload(fileName, fileBlob);
  return 'downloaded';
}
