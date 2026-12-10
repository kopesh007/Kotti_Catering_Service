import { requestTimeout } from './requestTimeout';
import { TA } from '../i18n/ta';
import type { DbResult } from '../db/dbDriver';
import type { CateringOrder } from '../models/order';

export function cloudRequest(action: string, init?: RequestInit, params?: Record<string, string>): Promise<Response> {
  const query = new URLSearchParams({ action, ...params });
  return fetch(`/api/kotti?${query}`, {
    ...init,
    credentials: 'same-origin',
    signal: init?.signal ?? requestTimeout(20_000),
  });
}

export function cloudJson(body: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export async function authenticateCloudAdmin(email: string, password: string) {
  try {
    const response = await cloudRequest('login', cloudJson({ email, password }));
    if (response.ok) return { error: null };
    if (response.status === 401) return { error: TA.admin.errors.invalidCredentials };
    if (response.status === 429) return { error: TA.admin.errors.lockedOut };
  } catch {
    // The app retains the unauthenticated view during an outage.
  }
  return { error: navigator.onLine ? TA.cloud.serviceUnavailable : TA.cloud.networkRequired };
}

export async function listAdminCloudOrders(): Promise<DbResult<CateringOrder[]> & { sessionExpired?: boolean }> {
  try {
    const orders: CateringOrder[] = [];
    let cursor: string | null = null;
    do {
      const response = await cloudRequest('admin-orders', {}, cursor ? { after: cursor } : undefined);
      if (response.status === 401) return { ok: false, sessionExpired: true };
      if (!response.ok) return { ok: false };
      const page: { orders: CateringOrder[]; next: string | null } = await response.json();
      orders.push(...page.orders);
      cursor = page.next;
    } while (cursor);
    orders.sort((first, second) => second.updatedAt.localeCompare(first.updatedAt));
    return { ok: true, data: orders };
  } catch {
    return { ok: false, errorMessage: TA.home.storageUnavailable };
  }
}
