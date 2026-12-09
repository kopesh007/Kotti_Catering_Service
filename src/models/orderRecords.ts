import type { OrderCustomerDetails, OrderService, SelectedFoodSnapshot } from './order';

function objectRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

export function normalizeCustomer(value: unknown): OrderCustomerDetails {
  const customer = objectRecord(value);
  const serviceRecord = objectRecord(customer.service);
  const guestCount = serviceRecord.guestCount;
  const service: OrderService | undefined = serviceRecord.type === 'labour' ? { type: 'labour' }
    : serviceRecord.type === 'contract' ? {
        type: 'contract',
        ...(typeof guestCount === 'number' && Number.isSafeInteger(guestCount) && guestCount > 0 ? { guestCount } : {}),
      } : undefined;
  const field = (key: keyof OrderCustomerDetails) => {
    const entry = customer[key];
    return typeof entry === 'string' || typeof entry === 'number' ? String(entry) : '';
  };
  return {
    ...(service ? { service } : {}),
    customerName: field('customerName'),
    phoneNumber: field('phoneNumber'),
    ceremonyType: field('ceremonyType'),
    eventDate: field('eventDate'),
    eventLocation: field('eventLocation'),
    additionalNotes: field('additionalNotes'),
  };
}

export function normalizeSelection(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((id): id is string => typeof id === 'string' && Boolean(id)))]
    : [];
}

export function normalizeSnapshots(value: unknown): SelectedFoodSnapshot[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((value) => {
    const row = objectRecord(value);
    if (typeof row.foodId !== 'string' || typeof row.categoryId !== 'string' ||
        typeof row.foodNameTa !== 'string' || typeof row.categoryNameTa !== 'string') return [];
    const optionalText = (entry: unknown) => typeof entry === 'string' ? entry : undefined;
    const optionalNumber = (entry: unknown) => typeof entry === 'number' && Number.isFinite(entry) ? entry : undefined;
    return [{
      foodId: row.foodId,
      categoryId: row.categoryId,
      foodNameTa: row.foodNameTa,
      categoryNameTa: row.categoryNameTa,
      dishRole: optionalText(row.dishRole),
      dishGroupNameTa: optionalText(row.dishGroupNameTa),
      dishGroupSort: optionalNumber(row.dishGroupSort),
      showDishGroups: typeof row.showDishGroups === 'boolean' ? row.showDishGroups : undefined,
      mealSort: optionalNumber(row.mealSort),
      imageRef: optionalText(row.imageRef),
      imageAssetId: optionalText(row.imageAssetId),
    }];
  });
}
