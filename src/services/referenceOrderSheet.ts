import type { GroupedSelectedFood } from '../components/stage2/contracts';
import { TA } from '../i18n/ta';
import type { CateringOrder } from '../models/order';
import { groupSelectedDishes } from './dishGroups';
import { formatTamilDate } from './orderService';

export const ORDER_SHEET_LETTERHEAD = './images/kotti-order-letterhead.png';

const WIDTH = 1086;
const HEIGHT = 1448;
// Coordinates in the original artwork. Keep the live content clear of its
// header, the inner gold frame and the flourishes at the foot of each page.
const MARGIN = 60;
const CONTENT_TOP = 360;
const CONTENT_BOTTOM = 1288;
const FOOTER_BASELINE = 1325;
const CONTENT_WIDTH = WIDTH - 2 * MARGIN;
const ROW_HEIGHT = 57;
const GROUP_HEADING_HEIGHT = 36;
const MEAL_HEADING_HEIGHT = 54;
const MEAL_PADDING = 15;
const COLUMN_GAP = 22;
const PANEL_GAP = 18;
const GROUP_GAP = 7;
const MEAL_OVERHEAD = MEAL_HEADING_HEIGHT + 9 + 8;
const NOTE_LINE_HEIGHT = 27;
const FONT_FAMILY = "'Noto Sans Tamil', 'Nirmala UI', Latha, 'Tamil MN', sans-serif";

const PALETTE = {
  white: '#ffffff',
  navy: '#17264f',
  blue: '#102f75',
  teal: '#12675e',
  muted: '#4e667a',
  background: '#f2f7fc',
  rule: '#dce7ef',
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

function wrapText(value: string, size: number, width: number, bold = false): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && estimateWidth(next, size, bold) > width) {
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

type MealSection = ReturnType<typeof mealSections>[number];

function takeMealSections(sections: MealSection[], availableHeight: number) {
  const visible: MealSection[] = [];
  let remainingHeight = availableHeight - MEAL_OVERHEAD;
  while (sections.length) {
    const section = sections[0];
    const headingHeight = section.title ? GROUP_HEADING_HEIGHT : 0;
    const count = Math.floor((remainingHeight - headingHeight - GROUP_GAP) / ROW_HEIGHT);
    if (count < 1) break;
    const items = section.items.slice(0, count);
    visible.push({ title: section.title, items });
    remainingHeight -= headingHeight + GROUP_GAP + items.length * ROW_HEIGHT;
    if (items.length === section.items.length) {
      sections.shift();
    } else {
      sections[0] = { title: section.title, items: section.items.slice(count) };
    }
  }
  return visible;
}

function renderMeal(
  title: string,
  sections: MealSection[],
  x: number,
  y: number,
  width: number,
  prefix: string,
  images: Record<string, string>,
): { markup: string; height: number } {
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
      const clipId = `${prefix}-photo-${sectionIndex}-${itemIndex}`;
      const photoX = innerX + innerWidth - 58;
      return `<g data-sheet-dish="">
        ${text(item.nameTa, innerX, top + 35, 24, innerWidth - (hasPhoto ? 69 : 0), { bold: true })}
        ${hasPhoto ? `<clipPath id="${clipId}"><rect x="${photoX}" y="${top + 6}" width="58" height="44" rx="7"/></clipPath>
          <image href="${escapeMarkup(source)}" x="${photoX}" y="${top + 6}" width="58" height="44"
            preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>` : ''}
        ${itemIndex < section.items.length - 1 ? `<line x1="${innerX}" x2="${innerX + innerWidth}" y1="${rowY}" y2="${rowY}" stroke="${PALETTE.rule}"/>` : ''}
      </g>`;
    }).join('');
    rowY += GROUP_GAP;
    return heading + dishes;
  }).join('');

  const height = rowY - y + 8;
  return {
    height,
    markup: `<g data-sheet-meal="">
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="13" fill="${PALETTE.white}" stroke="${PALETTE.rule}" stroke-width="1.5"/>
      <path d="M${x} ${y + MEAL_HEADING_HEIGHT}V${y + 13}q0-13 13-13h${width - 26}q13 0 13 13v${MEAL_HEADING_HEIGHT - 13}Z" fill="${PALETTE.blue}"/>
      ${text(title, innerX, y + 36, 28, innerWidth, { color: PALETTE.white, bold: true })}
      ${content}
    </g>`,
  };
}

export function buildReferenceOrderSheet(
  order: CateringOrder,
  groups: Meal[],
  images: Record<string, string> = {},
  letterhead = ORDER_SHEET_LETTERHEAD,
) {
  const prefix = `rs-${order.id.replace(/[^a-z0-9_-]/gi, '-')}`;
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
  const orderRef = `${TA.summary.orderRefLabel} ${order.orderNumber}`;
  const title = 'உணவுப் பட்டியல்';
  const accessibleTitle = [TA.brand.name, title, order.orderNumber, serviceLabel].filter(Boolean).join(' · ');
  const notes = wrapText(details.additionalNotes ? `${TA.summary.notesField} · ${details.additionalNotes}` : '',
    19, CONTENT_WIDTH - 44);

  const panels: string[][] = [[]];
  let currentY = CONTENT_TOP + 88;
  const nextPage = () => {
    panels.push([]);
    currentY = CONTENT_TOP + 57;
  };
  const add = (markup: string) => panels[panels.length - 1].push(markup);

  const fieldX = MARGIN + 22;
  const fieldGap = 20;
  const fieldWidth = (CONTENT_WIDTH - 44 - 2 * fieldGap) / 3;
  const fieldCenter = fieldX + fieldWidth + fieldGap;
  const fieldRight = fieldCenter + fieldWidth + fieldGap;
  const field = (label: string, value: string, x: number, y: number, width: number) => {
    const lines = wrapText(value, 23, width, true);
    return {
      height: 29 + Math.max(1, lines.length) * 27,
      markup: text(label, x, y, 17, width, { color: PALETTE.muted }) +
        lines.map((line, i) => text(line, x, y + 29 + i * 27, 23, width, { bold: true })).join(''),
    };
  };

  const firstRow = [
    field(TA.summary.customerNameField, details.customerName, fieldX, currentY + 27, fieldWidth),
    field(TA.summary.ceremonyField, details.ceremonyType, fieldCenter, currentY + 27, fieldWidth),
    field(TA.summary.dateField, formatTamilDate(details.eventDate), fieldRight, currentY + 27, fieldWidth),
  ];
  const secondRowY = currentY + 37 + Math.max(...firstRow.map((entry) => entry.height));
  const secondRow = [
    field(TA.summary.locationField, details.eventLocation, fieldX, secondRowY, 2 * fieldWidth + fieldGap),
    field(TA.summary.phoneField, details.phoneNumber, fieldRight, secondRowY, fieldWidth),
  ];
  const detailsBottom = secondRowY + Math.max(...secondRow.map((entry) => entry.height)) - 5;
  add(`<rect x="${MARGIN}" y="${currentY}" width="${CONTENT_WIDTH}" height="${detailsBottom - currentY}" rx="12" fill="${PALETTE.background}"/>
    ${[...firstRow, ...secondRow].map((entry) => entry.markup).join('')}`);
  currentY = detailsBottom + PANEL_GAP;

  let noteOffset = 0;
  while (noteOffset < notes.length) {
    const lineCount = Math.floor((CONTENT_BOTTOM - currentY - 14) / NOTE_LINE_HEIGHT);
    if (lineCount < 1) {
      nextPage();
      continue;
    }
    const lines = notes.slice(noteOffset, noteOffset + lineCount);
    const noteHeight = lines.length * NOTE_LINE_HEIGHT + 14;
    add(`<rect x="${MARGIN}" y="${currentY}" width="${CONTENT_WIDTH}" height="${noteHeight}" rx="12" fill="${PALETTE.background}"/>
      ${lines.map((line, index) => text(line, fieldX, currentY + 25 + index * NOTE_LINE_HEIGHT, 19, CONTENT_WIDTH - 44,
        { color: PALETTE.muted })).join('')}`);
    noteOffset += lines.length;
    currentY += noteHeight + PANEL_GAP;
  }

  for (let i = 0; i < groups.length; i += 2) {
    const meals = groups.slice(i, i + 2);
    const remaining = meals.map(mealSections);
    const cardWidth = meals.length === 1 ? CONTENT_WIDTH : (CONTENT_WIDTH - COLUMN_GAP) / 2;
    while (remaining.some((sections) => sections.length)) {
      const cards = meals.flatMap((meal, col) => {
        const sections = takeMealSections(remaining[col], CONTENT_BOTTOM - currentY);
        if (!sections.length) return [];
        const x = MARGIN + col * (cardWidth + COLUMN_GAP);
        return [renderMeal(meal.categoryNameTa, sections, x, currentY, cardWidth, `${prefix}-${panels.length}-${i + col}`, images)];
      });
      cards.forEach((card) => add(card.markup));
      if (remaining.some((sections) => sections.length)) {
        nextPage();
      } else {
        currentY += Math.max(...cards.map((card) => card.height)) + PANEL_GAP;
      }
    }
  }

  const dishCount = groups.reduce((total, group) => total + group.items.length, 0);
  if (!dishCount) {
    if (currentY + 36 > CONTENT_BOTTOM) nextPage();
    add(text(TA.summary.noFoodSelectedInOrder, MARGIN, currentY + 29, 21, CONTENT_WIDTH, { color: PALETTE.muted }));
  }

  const pages = panels.map((body, index) => {
    const titleId = `${prefix}-title-${index + 1}`;
    const firstPage = index === 0;
    const headingBaseline = CONTENT_TOP + 35;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}"
      font-family="${FONT_FAMILY}" xml:lang="ta" role="img" aria-labelledby="${titleId}" data-sheet-page="">
      <title id="${titleId}">${escapeMarkup(accessibleTitle)}</title>
      <image data-sheet-letterhead="" href="${escapeMarkup(letterhead)}" width="${WIDTH}" height="${HEIGHT}"/>
      ${text(title, MARGIN, headingBaseline, firstPage ? 35 : 28, CONTENT_WIDTH / 2, { color: PALETTE.blue, bold: true })}
      ${text(orderRef, WIDTH - MARGIN, firstPage ? CONTENT_TOP + 70 : headingBaseline,
        19, CONTENT_WIDTH / 2, { color: PALETTE.muted, end: true })}
      ${firstPage && serviceLabel ? `<g data-sheet-service="${service?.type}">
        <rect x="${badgeX}" y="${CONTENT_TOP + 7}" width="${badgeWidth}" height="37" rx="10" fill="${badgeBackground}" stroke="${badgeInk}" stroke-width="1.4"/>
        ${text(serviceLabel, badgeX + 18, CONTENT_TOP + 33, 21, badgeWidth - 36, { color: badgeInk, bold: true })}
      </g>` : ''}
      ${body.join('')}
      ${panels.length > 1 ? text(`${index + 1} / ${panels.length}`, MARGIN, FOOTER_BASELINE, 18, CONTENT_WIDTH / 2,
        { color: PALETTE.muted }) : ''}
      ${index === panels.length - 1 ? text(`${TA.summary.totalItemsLabel} ${dishCount}`, WIDTH - MARGIN, FOOTER_BASELINE, 19,
        CONTENT_WIDTH / 2, { color: PALETTE.blue, bold: true, end: true }) : ''}
    </svg>`;
  });

  return { pages, markup: pages.join(''), width: WIDTH, height: HEIGHT };
}
