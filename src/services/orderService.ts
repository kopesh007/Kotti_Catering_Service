import type { GroupedSelectedFood } from '../components/stage2/contracts';
import type { FoodCategory } from '../models/category';
import { createStableId, nowIsoString } from '../models/common.ts';
import type { FoodItem } from '../models/foodItem';
import type {
  CateringOrder,
  OrderCustomerDetails,
  SelectedFoodSnapshot,
} from '../models/order';
import { dishGroupLabel, getDishGroups, showsDishGroups } from './dishGroups.ts';
import { normalizePhoneNumber } from './orderValidation.ts';

export function buildOrderNumber(existingCount: number, now: Date = new Date()): string {
  const year = String(now.getFullYear()).slice(-2);
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const seq = String(existingCount + 1).padStart(3, '0');
  return `RK-${year}${month}${day}-${seq}`;
}

export function buildSelectedFoodSnapshots(
  selectedFoodIds: string[],
  categories: FoodCategory[],
  items: FoodItem[],
  previousSnapshots: SelectedFoodSnapshot[] = [],
): SelectedFoodSnapshot[] {
  const categoryMap = new Map(categories.map((cat) => [cat.id, cat]));
  const itemMap = new Map(items.map((item) => [item.id, item]));
  const uniqueIds = Array.from(new Set(selectedFoodIds));

  const previous = new Map(previousSnapshots.map((item) => [item.foodId, item]));
  const snapshots: SelectedFoodSnapshot[] = [];
  for (const foodId of uniqueIds) {
    const item = itemMap.get(foodId);
    if (!item) {
      const saved = previous.get(foodId);
      if (saved) snapshots.push(saved);
      continue;
    }
    const category = categoryMap.get(item.categoryId);
    const dishRole = item.dishRole ?? 'main';
    const groups = getDishGroups(category);
    const groupIndex = groups.findIndex((group) => group.id === dishRole);
    snapshots.push({
      foodId: item.id,
      categoryId: item.categoryId,
      dishRole,
      dishGroupNameTa: groups[groupIndex]?.nameTa ?? dishGroupLabel(dishRole),
      dishGroupSort: groupIndex < 0 ? groups.length : groupIndex,
      showDishGroups: category ? showsDishGroups(category) : true,
      mealSort: category?.sortOrder,
      foodNameTa: item.nameTa,
      categoryNameTa: category?.nameTa ?? 'மற்றவை',
      imageRef: item.imageRef,
      imageAssetId: item.imageAssetId,
    });
  }
  return snapshots;
}

export function createOrUpdateOrder(params: {
  existingOrder?: CateringOrder | null;
  existingOrderCount: number;
  customer: OrderCustomerDetails;
  selectedFoodIds: string[];
  categories: FoodCategory[];
  items: FoodItem[];
  usesSampleCatalog: boolean;
}): CateringOrder {
  const now = nowIsoString();
  const snapshots = buildSelectedFoodSnapshots(
    params.selectedFoodIds,
    params.categories,
    params.items,
    params.existingOrder?.selectedFoodSnapshots,
  );

  const sanitizedCustomer: OrderCustomerDetails = {
    ...(params.customer.service ? { service: params.customer.service } : {}),
    customerName: params.customer.customerName.trim(),
    phoneNumber: normalizePhoneNumber(params.customer.phoneNumber),
    ceremonyType: params.customer.ceremonyType.trim(),
    eventDate: params.customer.eventDate.trim(),
    eventLocation: params.customer.eventLocation.trim(),
    additionalNotes: params.customer.additionalNotes.trim(),
  };

  if (params.existingOrder) {
    return {
      ...params.existingOrder,
      status: 'saved',
      customer: sanitizedCustomer,
      selectedFoodIds: snapshots.map((s) => s.foodId),
      selectedFoodSnapshots: snapshots,
      usesSampleCatalog: params.usesSampleCatalog,
      updatedAt: now,
    };
  }

  return {
    id: createStableId('ord'),
    orderNumber: buildOrderNumber(params.existingOrderCount),
    status: 'saved',
    customer: sanitizedCustomer,
    selectedFoodIds: snapshots.map((s) => s.foodId),
    selectedFoodSnapshots: snapshots,
    usesSampleCatalog: params.usesSampleCatalog,
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function groupOrderFoodByCategory(
  order: CateringOrder,
  categories: FoodCategory[],
  items: FoodItem[]
): GroupedSelectedFood[] {
  const categoryOrder = new Map(categories.map((cat) => [cat.id, cat]));
  const itemMap = new Map(items.map((item) => [item.id, item]));

  const snapshotMap = new Map<string, SelectedFoodSnapshot>();
  for (const snap of order.selectedFoodSnapshots) {
    snapshotMap.set(snap.foodId, snap);
  }

  const groupMap = new Map<string, GroupedSelectedFood>();

  for (const foodId of order.selectedFoodIds) {
    const liveItem = itemMap.get(foodId);
    const snap = snapshotMap.get(foodId);
    const categoryId = snap?.categoryId ?? liveItem?.categoryId ?? 'other';
    const liveCat = categoryOrder.get(categoryId);
    const categoryNameTa = snap?.categoryNameTa ?? liveCat?.nameTa ?? 'மற்றவை';
    const foodNameTa = snap?.foodNameTa ?? liveItem?.nameTa;
    const dishRole = snap?.dishRole ?? liveItem?.dishRole ?? 'main';
    const imageRef = snap ? snap.imageRef : liveItem?.imageRef;
    const imageAssetId = snap ? snap.imageAssetId : liveItem?.imageAssetId;
    if (!foodNameTa) continue;

    let group = groupMap.get(categoryId);
    if (!group) {
      group = {
        categoryId,
        categoryNameTa,
        showDishGroups: snap?.showDishGroups ?? (snap
          ? categoryId !== 'cat_sample_snacks' && categoryNameTa !== 'மாலை சிற்றுண்டி'
          : liveCat ? showsDishGroups(liveCat) : true),
        mealSort: snap?.mealSort ?? liveCat?.sortOrder ?? 999,
        items: [],
      };
      groupMap.set(categoryId, group);
    }
    const liveGroup = getDishGroups(liveCat).find((entry) => entry.id === dishRole);
    group.items.push({
      id: foodId, nameTa: foodNameTa, dishRole, imageRef, imageAssetId,
      dishGroupNameTa: snap ? snap.dishGroupNameTa ?? dishGroupLabel(dishRole) : liveGroup?.nameTa,
      dishGroupSort: snap?.dishGroupSort,
    });
  }

  return [...groupMap.values()].sort((a, b) => a.mealSort - b.mealSort);
}

export function formatTamilDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}-${m}-${y}`;
}

export function formatTamilDateTime(isoStr: string): string {
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  const hours = parsed.getHours();
  const mins = String(parsed.getMinutes()).padStart(2, '0');
  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${day}-${month}-${year}, ${hour12}:${mins} ${period}`;
}
