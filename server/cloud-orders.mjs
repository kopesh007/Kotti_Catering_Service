import { createHash } from 'node:crypto';
import { z } from 'zod';
import { createOrUpdateOrder } from '../src/services/orderService.ts';
import { getTodayOrderDateString, MAX_ORDER_FOOD_ITEMS, MIN_ORDER_FOOD_ITEMS, ORDER_FIELD_LIMITS, validateOrderDetails } from '../src/services/orderValidation.ts';
import { publicCatalog } from './cloud-catalog.mjs';
import { cloudCollection } from './cloud-store.mjs';

const id = z.string().regex(/^[a-zA-Z0-9_:-]{1,160}$/);
const ownerToken = z.string().regex(/^[a-f0-9]{64}$/);
const date = z.iso.datetime();
const customer = z.object({
  customerName: z.string().max(ORDER_FIELD_LIMITS.customerName),
  phoneNumber: z.string().max(ORDER_FIELD_LIMITS.phoneNumber),
  ceremonyType: z.string().max(ORDER_FIELD_LIMITS.ceremonyType),
  eventDate: z.iso.date(),
  eventLocation: z.string().max(ORDER_FIELD_LIMITS.eventLocation),
  additionalNotes: z.string().max(ORDER_FIELD_LIMITS.additionalNotes),
  service: z.discriminatedUnion('type', [
    z.object({ type: z.literal('labour') }),
    z.object({ type: z.literal('contract'), guestCount: z.number().int().positive() }),
  ]),
});
const submission = z.object({
  owner: ownerToken,
  expectedUpdatedAt: date.optional(),
  order: z.object({
    id, createdAt: date, updatedAt: date,
    orderNumber: z.string().regex(/^RK-[0-9]{6}-[0-9]+-[A-F0-9]{12}$/),
    customer, selectedFoodIds: z.array(id).min(MIN_ORDER_FOOD_ITEMS).max(MAX_ORDER_FOOD_ITEMS),
  }),
});

export async function submitOrder(payload) {
  const validation = submission.safeParse(payload);
  if (!validation.success) return { status: 400 };
  const { owner, order, expectedUpdatedAt } = validation.data;
  const selected = [...new Set(order.selectedFoodIds)];
  if (selected.length < MIN_ORDER_FOOD_ITEMS || !validateOrderDetails(order.customer, { allowPastDate: true }).isValid ||
      Date.parse(order.updatedAt) < Date.parse(order.createdAt)) return { status: 400 };
  const ownership = createHash('sha256').update(owner).digest('hex');
  const editHash = expectedUpdatedAt === undefined ? undefined : createHash('sha256')
    .update(JSON.stringify({ expectedUpdatedAt, customer: order.customer, selected })).digest('hex');
  const orders = cloudCollection('orders');

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await orders.findOne({ _id: order.id });
    if (existing?.retired) return { status: 410 };
    if (existing && existing.owner !== ownership) return { status: 404 };
    if (existing && (expectedUpdatedAt === undefined || existing.lastEdit === editHash)) {
      return { status: 200, order: existing.order };
    }
    if (existing?.order.updatedAt !== expectedUpdatedAt) return { status: 409, errorCode: 'ORDER_CHANGED' };
    if (!existing && order.customer.eventDate < getTodayOrderDateString()) return { status: 400 };

    const catalog = await publicCatalog();
    const validIds = new Set([
      ...catalog.items.map(({ id }) => id),
      ...(existing?.order.selectedFoodSnapshots.map((item) => item.foodId) ?? []),
    ]);
    if (!selected.every((foodId) => validIds.has(foodId))) return { status: 409 };
    const now = new Date();
    const updatedAt = existing
      ? new Date(Math.max(now.getTime(), Date.parse(existing.order.updatedAt) + 1)).toISOString()
      : now.toISOString();
    const saved = {
      ...createOrUpdateOrder({
        existingOrder: existing?.order,
        existingOrderCount: 0,
        customer: order.customer,
        categories: catalog.categories,
        items: catalog.items,
        selectedFoodIds: selected,
        usesSampleCatalog: catalog.isSampleOnly,
      }),
      id: order.id,
      orderNumber: existing?.order.orderNumber ?? order.orderNumber,
      createdAt: existing?.order.createdAt ?? updatedAt,
      updatedAt,
    };
    if (existing) {
      const result = await orders.updateOne({ _id: order.id, owner: ownership, 'order.updatedAt': existing.order.updatedAt }, {
        $set: { order: saved, lastEdit: editHash },
      });
      if (result.matchedCount) return { status: 200, order: saved };
    } else {
      try {
        await orders.insertOne({ _id: order.id, owner: ownership, order: saved });
        return { status: 201, order: saved };
      } catch (error) {
        if (error?.code !== 11000) throw error;
      }
    }
  }
  return { status: 409, errorCode: 'ORDER_CHANGED' };
}

export async function readCloudOrder(payload) {
  const parsed = z.object({ id, owner: ownerToken }).safeParse(payload);
  if (!parsed.success) return null;
  const owner = createHash('sha256').update(parsed.data.owner).digest('hex');
  const record = await cloudCollection('orders').findOne({ _id: parsed.data.id, owner, retired: { $ne: true } });
  return record?.order ?? null;
}

export async function listCloudOrders(cursor) {
  const entries = await cloudCollection('orders')
    .find({ retired: { $ne: true }, ...(cursor ? { _id: { $gt: id.parse(cursor) } } : {}) }, { projection: { order: 1 } })
    .sort({ _id: 1 }).limit(25).toArray();
  return { orders: entries.map(({ order }) => order), next: entries.length === 25 ? entries.at(-1)._id : null };
}

export async function deleteCloudOrder(orderId) {
  if (!id.safeParse(orderId).success) return 400;
  const result = await cloudCollection('orders').replaceOne({ _id: orderId, retired: { $ne: true } }, {
    _id: orderId, retired: true,
  });
  return result.matchedCount ? 200 : 404;
}
