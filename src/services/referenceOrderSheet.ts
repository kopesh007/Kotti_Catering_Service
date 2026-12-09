import type { GroupedSelectedFood } from '../components/stage2/contracts';
import { TEMPLE_FOOTER_ART_SVG } from '../data/menuTemplateSvg';
import { TA } from '../i18n/ta';
import type { CateringOrder } from '../models/order';
import { groupSelectedDishes } from './dishGroups';
import { formatTamilDate } from './orderService';

export const ORDER_SHEET_LOGO = './images/rk-logo.jpg';
export const ORDER_SHEET_LOGO_KEY = '__sheet_logo__';

const WIDTH = 1054;
const FRAME_INSET = 25;
const MARGIN = 69;
const CONTENT_WIDTH = WIDTH - 2 * MARGIN;
const ROW_HEIGHT = 57;
const GROUP_HEADING_HEIGHT = 36;
const MEAL_HEADING_HEIGHT = 54;
const MEAL_PADDING = 15;
const COLUMN_GAP = 22;
const FONT_FAMILY = "'Noto Sans Tamil', 'Nirmala UI', Latha, 'Tamil MN', sans-serif";

const PALETTE = {
  white: '#ffffff',
  navy: '#183550',
  blue: '#235985',
  teal: '#12675e',
  muted: '#4e667a',
  background: '#f2f7fc',
  rule: '#dce7ef',
  frame: '#9bbbbf',
  ornament: '#4d9389',
};

export function escapeMarkup(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] ?? character);
}

let measurementContext: CanvasRenderingContext2D | null = null;

function estimateWidth(value: string, fontSize: number, bold = false): number {
  if (typeof CanvasRenderingContext2D !== 'undefined') {
    measurementContext ??= document.createElement('canvas').getContext('2d');
    if (measurementContext) {
      measurementContext.font = `${bold ? 700 : 500} ${fontSize}px ${FONT_FAMILY}`;
      return measurementContext.measureText(value).width * 1.05;
    }
  }
  return [...value].reduce((width, char) => {
    if (/\p{Mark}/u.test(char)) return width + fontSize * 0.26;
    return width + fontSize * (/\p{Script=Tamil}/u.test(char) ? 1.12 : 0.62);
  }, 0);
}

function text(value: string, x: number, y: number, size: number, maxWidth: number,
  options: { color?: string; bold?: boolean; end?: boolean } = {}): string {
  const squeeze = estimateWidth(value, size, options.bold) > maxWidth
    ? ` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${options.bold ? 700 : 500}"
    text-anchor="${options.end ? 'end' : 'start'}" fill="${options.color ?? PALETTE.navy}"${squeeze}>${escapeMarkup(value)}</text>`;
}

function noteLines(note: string): string[] {
  const words = note.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && estimateWidth(next, 19) > CONTENT_WIDTH - 44) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function canUseImage(src: string): boolean {
  return /^(data:image\/|blob:|\.\/images\/|\/images\/|https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/)/i.test(src);
}

type Meal = GroupedSelectedFood;

function mealSections(meal: Meal) {
  return meal.showDishGroups
    ? groupSelectedDishes(meal.items)
    : [{ title: '', items: meal.items }];
}

function renderMeal(
  meal: Meal,
  index: number,
  x: number,
  y: number,
  width: number,
  prefix: string,
  images: Record<string, string>,
): { markup: string; height: number } {
  const sections = mealSections(meal);
  let rowY = y + MEAL_HEADING_HEIGHT + 9;
  const innerX = x + MEAL_PADDING;
  const innerWidth = width - 2 * MEAL_PADDING;

  const content = sections.map((section, sectionIndex) => {
    const heading = section.title
      ? text(section.title, innerX, rowY + 27, 21, innerWidth, { color: PALETTE.teal, bold: true })
      : '';
    if (section.title) rowY += GROUP_HEADING_HEIGHT;
    const dishes = section.items.map((item, itemIndex) => {
      const top = rowY;
      rowY += ROW_HEIGHT;
      const source = images[item.id] ?? item.imageRef ?? '';
      const hasPhoto = canUseImage(source);
      const clipId = `${prefix}-photo-${index}-${sectionIndex}-${itemIndex}`;
      const photoX = innerX + innerWidth - 58;
      return `<g data-sheet-dish="">
        ${text(item.nameTa, innerX, top + 35, 24, innerWidth - (hasPhoto ? 69 : 0), { bold: true })}
        ${hasPhoto ? `<clipPath id="${clipId}"><rect x="${photoX}" y="${top + 6}" width="58" height="44" rx="7"/></clipPath>
          <image href="${escapeMarkup(source)}" x="${photoX}" y="${top + 6}" width="58" height="44"
            preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>` : ''}
        ${itemIndex < section.items.length - 1 ? `<line x1="${innerX}" x2="${innerX + innerWidth}" y1="${rowY}" y2="${rowY}" stroke="${PALETTE.rule}"/>` : ''}
      </g>`;
    }).join('');
    rowY += 7;
    return heading + dishes;
  }).join('');

  const height = rowY - y + 8;
  return {
    height,
    markup: `<g data-sheet-meal="">
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="13" fill="${PALETTE.white}" stroke="${PALETTE.rule}" stroke-width="1.5"/>
      <path d="M${x} ${y + MEAL_HEADING_HEIGHT}V${y + 13}q0-13 13-13h${width - 26}q13 0 13 13v${MEAL_HEADING_HEIGHT - 13}Z" fill="${PALETTE.teal}"/>
      ${text(meal.categoryNameTa, innerX, y + 36, 28, innerWidth, { color: PALETTE.white, bold: true })}
      ${content}
    </g>`,
  };
}

// Reuse the approved gopuram artwork in a quiet teal footer. The SVG itself
// remains vector artwork in print and is identical across export formats.
const TEMPLE_MOTIF = TEMPLE_FOOTER_ART_SVG
  .replace('<svg ', '<svg data-sheet-temple="" x="243" width="568" height="109" ')
  .replace('0 0 760 120', '105 0 550 120')
  .replace('#b59449', PALETTE.ornament)
  .replace(/#fcf7eb/g, PALETTE.white)
  .replace('opacity="0.42"', 'opacity="0.52"');

function kolam(x: number, y: number, rotation: number): string {
  return `<g transform="translate(${x} ${y}) rotate(${rotation})"
      fill="none" stroke="${PALETTE.ornament}" stroke-width="1.3" stroke-linecap="round" aria-hidden="true">
    <path d="M-11 0C-17-6-9-15-3-10C2-6-3-2 0 0C3 2 6-2 10 3C15 9 6 17 0 11C-6 17-15 9-10 3C-6-2-3 2 0 0C3-2-2-6 3-10C9-15 17-6 11 0"/>
    <path d="M-6 0 0-6 6 0 0 6Z"/>
    <circle r="1.15" fill="${PALETTE.ornament}" stroke="none"/>
  </g>`;
}

export function buildReferenceOrderSheet(
  order: CateringOrder,
  groups: Meal[],
  images: Record<string, string> = {},
): { markup: string; width: number; height: number } {
  const prefix = `rs-${order.id.replace(/[^a-z0-9_-]/gi, '-')}`;
  const titleId = `${prefix}-title`;
  const logoClipId = `${prefix}-logo-clip`;
  const providedLogo = images[ORDER_SHEET_LOGO_KEY];
  const logo = providedLogo && canUseImage(providedLogo) ? providedLogo : ORDER_SHEET_LOGO;
  const details = order.customer;
  const service = details.service;
  const serviceLabels = TA.orderService;
  const serviceName = service?.type === 'contract' ? serviceLabels.contract
    : service?.type === 'labour' ? serviceLabels.labour : '';
  const guestLabel = service?.type === 'contract' && service.guestCount ? serviceLabels.guestDisplay(service.guestCount) : '';
  const serviceLabel = serviceName ? [serviceLabels.serviceLabel, serviceName, guestLabel].filter(Boolean).join(' · ') : '';
  const badgeInk = service?.type === 'contract' ? PALETTE.blue : PALETTE.teal;
  const badgeBackground = service?.type === 'contract' ? '#e6f0fa' : '#e5f4ef';
  const badgeWidth = Math.min(CONTENT_WIDTH / 2, Math.ceil(estimateWidth(serviceLabel, 21, true) + 38));
  const badgeX = WIDTH - MARGIN - badgeWidth;
  const accessibleTitle = [TA.brand.name, TA.summary.pageTitle, order.orderNumber, serviceLabel].filter(Boolean).join(' · ');
  const notes = noteLines(details.additionalNotes ? `${TA.summary.notesField} · ${details.additionalNotes}` : '');
  const infoY = 235;
  const infoHeight = 143 + notes.length * 27 + (notes.length ? 12 : 0);
  const fieldX = MARGIN + 22;
  const fieldGap = 20;
  const fieldWidth = (CONTENT_WIDTH - 44 - 2 * fieldGap) / 3;
  const fieldCenter = fieldX + fieldWidth + fieldGap;
  const fieldRight = fieldCenter + fieldWidth + fieldGap;

  const field = (label: string, value: string, x: number, y: number, width: number) =>
    text(label, x, y, 17, width, { color: PALETTE.muted }) +
    text(value, x, y + 29, 23, width, { bold: true });

  let currentY = infoY + infoHeight + 25;
  const panels: string[] = [];
  for (let i = 0; i < groups.length; i += 2) {
    const row = groups.slice(i, i + 2);
    const cardWidth = row.length === 1 ? CONTENT_WIDTH : (CONTENT_WIDTH - COLUMN_GAP) / 2;
    const cards = row.map((meal, col) =>
      renderMeal(meal, i + col, MARGIN + col * (cardWidth + COLUMN_GAP), currentY, cardWidth, prefix, images));
    panels.push(...cards.map((card) => card.markup));
    currentY += Math.max(...cards.map((card) => card.height)) + 21;
  }

  if (!groups.length) {
    panels.push(text(TA.summary.noFoodSelectedInOrder, MARGIN, currentY + 29, 21, CONTENT_WIDTH, { color: PALETTE.muted }));
    currentY += 57;
  }

  const dishCount = groups.reduce((total, group) => total + group.items.length, 0);
  const templeY = currentY + 44;
  const height = templeY + 109 + FRAME_INSET + 17;
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}"
      font-family="${FONT_FAMILY}" role="img" aria-labelledby="${titleId}">
    <title id="${titleId}">${escapeMarkup(accessibleTitle)}</title>
    <rect width="${WIDTH}" height="${height}" fill="${PALETTE.white}"/>
    <rect data-sheet-frame="" x="${FRAME_INSET}" y="${FRAME_INSET}"
      width="${WIDTH - 2 * FRAME_INSET}" height="${height - 2 * FRAME_INSET}"
      rx="17" fill="none" stroke="${PALETTE.frame}" stroke-width="1.6"/>
    ${kolam(FRAME_INSET + 24, FRAME_INSET + 22, -45)}
    ${kolam(WIDTH - FRAME_INSET - 24, FRAME_INSET + 22, 45)}
    ${kolam(FRAME_INSET + 24, height - FRAME_INSET - 22, 45)}
    ${kolam(WIDTH - FRAME_INSET - 24, height - FRAME_INSET - 22, -45)}
    <clipPath id="${logoClipId}"><rect x="${MARGIN}" y="53" width="82" height="82" rx="14"/></clipPath>
    <image href="${escapeMarkup(logo)}" x="${MARGIN}" y="53" width="82" height="82"
      preserveAspectRatio="xMidYMid slice" clip-path="url(#${logoClipId})"/>
    ${text(TA.brand.name, MARGIN + 102, 84, 34, CONTENT_WIDTH - 102, { bold: true })}
    ${text(TA.brand.role, MARGIN + 102, 114, 21, CONTENT_WIDTH - 102, { color: PALETTE.teal, bold: true })}
    ${text(TA.brand.tagline, MARGIN + 102, 142, 18, CONTENT_WIDTH - 102, { color: PALETTE.muted })}
    ${serviceLabel ? `<g data-sheet-service="${service?.type}">
      <rect x="${badgeX}" y="148" width="${badgeWidth}" height="37" rx="10" fill="${badgeBackground}" stroke="${badgeInk}" stroke-width="1.4"/>
      ${text(serviceLabel, badgeX + 18, 174, 21, badgeWidth - 36, { color: badgeInk, bold: true })}
    </g>` : ''}
    ${text('உணவுப் பட்டியல்', MARGIN, 206, 35, CONTENT_WIDTH / 2, { color: PALETTE.blue, bold: true })}
    ${text(`${TA.summary.orderRefLabel} ${order.orderNumber}`, WIDTH - MARGIN, 205, 19, CONTENT_WIDTH / 2 - 10,
      { color: PALETTE.muted, end: true })}
    <line x1="${MARGIN}" x2="${WIDTH - MARGIN}" y1="219" y2="219" stroke="${PALETTE.teal}" stroke-width="2"/>
    <rect x="${MARGIN}" y="${infoY}" width="${CONTENT_WIDTH}" height="${infoHeight}" rx="14" fill="${PALETTE.background}"/>
    ${field(TA.summary.customerNameField, details.customerName, fieldX, infoY + 28, fieldWidth)}
    ${field(TA.summary.ceremonyField, details.ceremonyType, fieldCenter, infoY + 28, fieldWidth)}
    ${field(TA.summary.dateField, formatTamilDate(details.eventDate), fieldRight, infoY + 28, fieldWidth)}
    ${field(TA.summary.locationField, details.eventLocation, fieldX, infoY + 95, 2 * fieldWidth + fieldGap)}
    ${field(TA.summary.phoneField, details.phoneNumber, fieldRight, infoY + 95, fieldWidth)}
    ${notes.map((line, index) => text(line, fieldX, infoY + 157 + index * 27, 19, CONTENT_WIDTH - 44,
      { color: PALETTE.muted })).join('')}
    ${panels.join('')}
    <line x1="${MARGIN}" x2="${WIDTH - MARGIN}" y1="${currentY}" y2="${currentY}" stroke="${PALETTE.rule}"/>
    ${text(`${TA.summary.totalItemsLabel} ${dishCount}`, WIDTH - MARGIN, currentY + 30, 19, CONTENT_WIDTH,
      { color: PALETTE.teal, bold: true, end: true })}
    ${TEMPLE_MOTIF.replace('<svg ', `<svg y="${templeY}" `)}
  </svg>`;
  return { markup, width: WIDTH, height };
}
