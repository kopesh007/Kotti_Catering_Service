import { z } from 'zod';
import { allowAttempt, getAdmin, loginAdmin, logoutAdmin } from '../server/cloud-auth.mjs';
import { mutateCatalog, publicCatalog } from '../server/cloud-catalog.mjs';
import { deleteCloudOrder, listCloudOrders, readCloudOrder, submitOrder } from '../server/cloud-orders.mjs';

const account = z.object({
  email: z.string().trim().toLowerCase().pipe(z.literal('admin@kotti')),
  password: z.string().min(1).max(128),
});
const apiResponse = (status, body = { ok: status < 400 }, headers) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

async function cappedRequest(request, byteLimit) {
  if (Number(request.headers.get('content-length')) > byteLimit || !request.body) return null;
  const chunks = [];
  let length = 0;
  const reader = request.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > byteLimit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(Buffer.concat(chunks), { headers: request.headers });
}

async function jsonBody(request, limit) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  const body = await cappedRequest(request, limit);
  return body?.json().catch(() => null) ?? null;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    const method = request.method;
    try {
      if (method !== 'GET' && request.headers.get('origin') !== url.origin) return apiResponse(403);
      if (action === 'catalog' && method === 'GET') return apiResponse(200, await publicCatalog());
      if (action === 'login' && method === 'POST') {
        const login = account.safeParse(await jsonBody(request, 2048));
        if (!login.success) return apiResponse(400);
        const result = await loginAdmin(request, login.data);
        return apiResponse(result.status, undefined, result.cookie ? { 'Set-Cookie': result.cookie } : {});
      }
      if (action === 'logout' && method === 'POST') {
        return apiResponse(200, undefined, { 'Set-Cookie': await logoutAdmin(request) });
      }
      if (action === 'order' && method === 'POST') {
        if (!(await allowAttempt(request, 'orders', 45, 60))) return apiResponse(429);
        const result = await submitOrder(await jsonBody(request, 64_000));
        return apiResponse(result.status, result.order ? { ok: true, data: result.order } :
          result.errorCode ? { ok: false, errorCode: result.errorCode } : undefined);
      }
      if (action === 'order-detail' && method === 'POST') {
        if (!(await allowAttempt(request, 'order-detail', 90, 60))) return apiResponse(429);
        const order = await readCloudOrder(await jsonBody(request, 2048));
        return order ? apiResponse(200, { ok: true, data: order }) : apiResponse(404);
      }

      if (!(await getAdmin(request))) return apiResponse(401);
      if (action === 'admin-catalog' && method === 'GET') return apiResponse(200, await publicCatalog(true));
      if (action === 'admin-catalog' && method === 'POST') {
        if (!(await allowAttempt(request, 'catalog-mutations', 40, 60))) return apiResponse(429);
        if (!request.headers.get('content-type')?.startsWith('multipart/form-data;')) return apiResponse(415);
        const body = await cappedRequest(request, 3_050_000);
        if (!body) return apiResponse(413);
        const form = await body.formData().catch(() => null);
        if (!form) return apiResponse(400);
        const command = form.get('command');
        const photo = form.get('photo');
        if (typeof command !== 'string' || command.length > 32_000 ||
            (photo !== null && !(photo instanceof File))) return apiResponse(400);
        let payload;
        try { payload = JSON.parse(command); } catch { return apiResponse(400); }
        const result = await mutateCatalog(payload, photo);
        return apiResponse(result.status, result.body);
      }
      if (action === 'admin-orders' && method === 'GET') {
        const cursor = url.searchParams.get('after');
        if (cursor && !/^[a-zA-Z0-9_:-]{1,160}$/.test(cursor)) return apiResponse(400);
        return apiResponse(200, await listCloudOrders(cursor));
      }
      if (action === 'admin-orders' && method === 'DELETE') {
        return apiResponse(await deleteCloudOrder(url.searchParams.get('id')));
      }
      return apiResponse(404);
    } catch (error) {
      console.error('Kotti cloud request failed.', error?.name);
      return apiResponse(503);
    }
  },
};
