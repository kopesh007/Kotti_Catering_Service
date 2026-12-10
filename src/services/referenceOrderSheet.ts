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
type Dish = Meal['items'][number];

function mealHeight(sections: MealSection[]): number {
  return MEAL_OVERHEAD + sections.reduce((height, section) =>
    height + (section.title ? GROUP_HEADING_HEIGHT : 0) + section.items.length * ROW_HEIGHT + GROUP_GAP, 0);
}

function renderDish(
  item: Dish,
  source: string,
  clipId: string,
  layout: { x: number; y: number; width: number; rowHeight: number; fontSize: number; photoWidth: number; photoHeight: number },
  divider: boolean,
): string {
  const { x, y, width, rowHeight, fontSize, photoWidth, photoHeight } = layout;
  const hasPhoto = canUseImage(source);
  const photoX = x + width - photoWidth;
  const photoY = y + (rowHeight - photoHeight) / 2;
  return `<g data-sheet-dish="">
    ${text(item.nameTa, x, y + (rowHeight + fontSize * 0.55) / 2, fontSize,
      width - (hasPhoto ? photoWidth + 6 : 0), { bold: true })}
    ${hasPhoto ? `<clipPath id="${clipId}"><rect x="${photoX}" y="${photoY}" width="${photoWidth}" height="${photoHeight}" rx="${Math.min(7, photoHeight / 6)}"/></clipPath>
      <image href="${escapeMarkup(source)}" x="${photoX}" y="${photoY}" width="${photoWidth}" height="${photoHeight}"
        preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>` : ''}
    ${divider ? `<line x1="${x}" x2="${x + width}" y1="${y + rowHeight}" y2="${y + rowHeight}" stroke="${PALETTE.rule}"/>` : ''}
  </g>`;
}

function renderMeal(
  title: string,
  sections: MealSection[],
  x: number,
  y: number,
  width: number,
  prefix: string,
  images: Record<string, string>,
): string {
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
      return renderDish(item, images[item.id] ?? item.imageRef ?? '', `${prefix}-photo-${sectionIndex}-${itemIndex}`, {
        x: innerX, y: top, width: innerWidth, rowHeight: ROW_HEIGHT, fontSize: 24, photoWidth: 58, photoHeight: 44,
      }, itemIndex < section.items.length - 1);
    }).join('');
    rowY += GROUP_GAP;
    return heading + dishes;
  }).join('');

  const height = rowY - y + 8;
  return `<g data-sheet-meal="">
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="13" fill="${PALETTE.white}" stroke="${PALETTE.rule}" stroke-width="1.5"/>
      <path d="M${x} ${y + MEAL_HEADING_HEIGHT}V${y + 13}q0-13 13-13h${width - 26}q13 0 13 13v${MEAL_HEADING_HEIGHT - 13}Z" fill="${PALETTE.blue}"/>
      ${text(title, innerX, y + 36, 28, innerWidth, { color: PALETTE.white, bold: true })}
      ${content}
    </g>`;
}

type MenuDish = { meal: Meal; section: MealSection; item: Dish };
const COMPACT_MEAL_ROWS = 1.2;
const COMPACT_GROUP_ROWS = 0.9;
const COMPACT_COLUMN_GAP = 12;
const MAX_MENU_COLUMNS = 5;

function headingRows(previous: MenuDish | undefined, dish: MenuDish): number {
  const newMeal = previous?.meal !== dish.meal;
  return (newMeal ? COMPACT_MEAL_ROWS : 0) +
    (dish.section.title && (newMeal || previous?.section !== dish.section) ? COMPACT_GROUP_ROWS : 0);
}

function balanceMenuColumns(dishes: MenuDish[], count: number) {
  function split(capacity: number) {
    const columns: { dishes: MenuDish[]; rows: number }[] = [];
    let column: typeof columns[number] = { dishes: [], rows: 0 };
    for (const dish of dishes) {
      let rows = headingRows(column.dishes.at(-1), dish) + 1;
      if (column.dishes.length && column.rows + rows > capacity) {
        columns.push(column);
        column = { dishes: [], rows: 0 };
        rows = headingRows(undefined, dish) + 1;
      }
      column.dishes.push(dish);
      column.rows += rows;
    }
    if (column.dishes.length) columns.push(column);
    return columns;
  }

  let low = Math.floor(dishes.length / count);
  let high = Math.ceil(dishes.length * (1 + COMPACT_MEAL_ROWS + COMPACT_GROUP_ROWS));
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (split(middle).length > count) low = middle + 1;
    else high = middle;
  }
  return split(high);
}

function renderCompactMenu(dishes: MenuDish[], top: number, prefix: string, images: Record<string, string>) {
  const height = CONTENT_BOTTOM - top;
  let columns = balanceMenuColumns(dishes, 2);
  const tallest = () => Math.max(...columns.map(({ rows }) => rows));
  for (let count = 3; count <= MAX_MENU_COLUMNS && height / tallest() < 28; count += 1) {
    columns = balanceMenuColumns(dishes, count);
  }
  const width = (CONTENT_WIDTH - (columns.length - 1) * COMPACT_COLUMN_GAP) / columns.length;
  const rowHeight = Math.min(39, height / tallest());
  const fontSize = Math.min(20, rowHeight * 0.67);
  const photoHeight = rowHeight * 0.83;
  const photoWidth = Math.min(54, photoHeight * 1.29);

  return columns.map((column, columnIndex) => {
    const x = MARGIN + columnIndex * (width + COMPACT_COLUMN_GAP);
    let y = top;
    let previous: MenuDish | undefined;
    const content = column.dishes.map((dish, index) => {
      const newMeal = previous?.meal !== dish.meal;
      const newSection = dish.section.title && (newMeal || previous?.section !== dish.section);
      const mealHeading = newMeal ? `<rect x="${x}" y="${y}" width="${width}" height="${COMPACT_MEAL_ROWS * rowHeight}" rx="4" fill="${PALETTE.blue}"/>
        ${text(dish.meal.categoryNameTa, x + 6, y + rowHeight * 0.82, fontSize, width - 12, { color: PALETTE.white, bold: true })}` : '';
      if (newMeal) y += COMPACT_MEAL_ROWS * rowHeight;
      const sectionHeading = newSection
        ? text(dish.section.title, x + 6, y + rowHeight * 0.65, fontSize * 0.85, width - 12, { color: PALETTE.teal, bold: true })
        : '';
      if (newSection) y += COMPACT_GROUP_ROWS * rowHeight;
      const item = renderDish(dish.item, images[dish.item.id] ?? dish.item.imageRef ?? '', `${prefix}-compact-${columnIndex}-${index}`, {
        x: x + 6, y, width: width - 12, rowHeight, fontSize, photoWidth, photoHeight,
      }, true);
      previous = dish;
      y += rowHeight;
      return mealHeading + sectionHeading + item;
    }).join('');
    return `<g data-sheet-column="">${content}</g>`;
  }).join('');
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

  const detailsTop = CONTENT_TOP + 88;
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
    field(TA.summary.customerNameField, details.customerName, fieldX, detailsTop + 27, fieldWidth),
    field(TA.summary.ceremonyField, details.ceremonyType, fieldCenter, detailsTop + 27, fieldWidth),
    field(TA.summary.dateField, formatTamilDate(details.eventDate), fieldRight, detailsTop + 27, fieldWidth),
  ];
  const secondRowY = detailsTop + 37 + Math.max(...firstRow.map((entry) => entry.height));
  const secondRow = [
    field(TA.summary.locationField, details.eventLocation, fieldX, secondRowY, 2 * fieldWidth + fieldGap),
    field(TA.summary.phoneField, details.phoneNumber, fieldRight, secondRowY, fieldWidth),
  ];
  const detailsBottom = secondRowY + Math.max(...secondRow.map((entry) => entry.height)) - 5;
  const notesTop = detailsBottom + PANEL_GAP;
  const notesHeight = notes.length ? notes.length * NOTE_LINE_HEIGHT + 14 : 0;
  const detailsHeight = (notesHeight ? notesTop + notesHeight : detailsBottom) - detailsTop;
  // Long customer notes share the same space without pushing the menu below the frame.
  const detailsScale = Math.min(1, 265 / detailsHeight);
  const menuTop = detailsTop + detailsHeight * detailsScale + PANEL_GAP;
  const detailsMarkup = `<g transform="translate(0 ${detailsTop}) scale(1 ${detailsScale}) translate(0 -${detailsTop})">
    <rect x="${MARGIN}" y="${detailsTop}" width="${CONTENT_WIDTH}" height="${detailsBottom - detailsTop}" rx="12" fill="${PALETTE.background}"/>
    ${[...firstRow, ...secondRow].map((entry) => entry.markup).join('')}
    ${notesHeight ? `<rect x="${MARGIN}" y="${notesTop}" width="${CONTENT_WIDTH}" height="${notesHeight}" rx="12" fill="${PALETTE.background}"/>
      ${notes.map((line, index) => text(line, fieldX, notesTop + 25 + index * NOTE_LINE_HEIGHT, 19, CONTENT_WIDTH - 44,
        { color: PALETTE.muted })).join('')}` : ''}
  </g>`;

  const meals = groups.map((meal) => ({ meal, sections: mealSections(meal) }));
  const mealRows = [];
  for (let i = 0; i < meals.length; i += 2) {
    const entries = meals.slice(i, i + 2);
    mealRows.push({ entries, height: Math.max(...entries.map(({ sections }) => mealHeight(sections))) });
  }
  const naturalMenuHeight = mealRows.reduce((height, row) => height + row.height, 0) + (mealRows.length - 1) * PANEL_GAP;
  const dishes = meals.flatMap(({ meal, sections }) =>
    sections.flatMap((section) => section.items.map((item) => ({ meal, section, item }))));
  let menuMarkup: string;
  if (!dishes.length) {
    menuMarkup = text(TA.summary.noFoodSelectedInOrder, MARGIN, menuTop + 29, 21, CONTENT_WIDTH, { color: PALETTE.muted });
  } else if (menuTop + naturalMenuHeight > CONTENT_BOTTOM) {
    menuMarkup = renderCompactMenu(dishes, menuTop, prefix, images);
  } else {
    let y = menuTop;
    menuMarkup = mealRows.map(({ entries, height }, row) => {
      const width = entries.length === 1 ? CONTENT_WIDTH : (CONTENT_WIDTH - COLUMN_GAP) / 2;
      const markup = entries.map(({ meal, sections }, col) =>
        renderMeal(meal.categoryNameTa, sections, MARGIN + col * (width + COLUMN_GAP), y, width,
          `${prefix}-${row}-${col}`, images)).join('');
      y += height + PANEL_GAP;
      return markup;
    }).join('');
  }

  const titleId = `${prefix}-title`;
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}"
    font-family="${FONT_FAMILY}" xml:lang="ta" role="img" aria-labelledby="${titleId}" data-sheet-page="">
    <title id="${titleId}">${escapeMarkup(accessibleTitle)}</title>
    <image data-sheet-letterhead="" href="${escapeMarkup(letterhead)}" width="${WIDTH}" height="${HEIGHT}"/>
    ${text(title, MARGIN, CONTENT_TOP + 35, 35, CONTENT_WIDTH / 2, { color: PALETTE.blue, bold: true })}
    ${text(orderRef, WIDTH - MARGIN, CONTENT_TOP + 70, 19, CONTENT_WIDTH / 2, { color: PALETTE.muted, end: true })}
    ${serviceLabel ? `<g data-sheet-service="${service?.type}">
      <rect x="${badgeX}" y="${CONTENT_TOP + 7}" width="${badgeWidth}" height="37" rx="10" fill="${badgeBackground}" stroke="${badgeInk}" stroke-width="1.4"/>
      ${text(serviceLabel, badgeX + 18, CONTENT_TOP + 33, 21, badgeWidth - 36, { color: badgeInk, bold: true })}
    </g>` : ''}
    ${detailsMarkup}
    ${menuMarkup}
    ${text(`${TA.summary.totalItemsLabel} ${dishes.length}`, WIDTH - MARGIN, FOOTER_BASELINE, 19,
      CONTENT_WIDTH / 2, { color: PALETTE.blue, bold: true, end: true })}
  </svg>`;

  return { markup, width: WIDTH, height: HEIGHT };
}
