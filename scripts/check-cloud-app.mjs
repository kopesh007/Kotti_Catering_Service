import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import api from '../api/kotti.mjs';
import { provisionAdmin } from '../server/cloud-auth.mjs';
import { cloudCollection } from '../server/cloud-store.mjs';
import { getCloudinaryClient } from '../server/cloudinary.mjs';

process.env.KOTTI_COLLECTION_PREFIX = `qa_${randomBytes(8).toString('hex')}_`;
const origin = 'http://127.0.0.1:4183';
let cookie;
const uploadedPhotos = [];
const email = 'admin@kotti';
const password = randomBytes(16).toString('hex');

async function call(action, { method = 'GET', body, signedIn = false, source = origin, extra = '' } = {}) {
  const headers = { Origin: source };
  if (signedIn) headers.Cookie = cookie;
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  return api.fetch(new Request(`${origin}/api/kotti?action=${action}${extra}`, {
    method, headers, body: body && !(body instanceof FormData) ? JSON.stringify(body) : body,
  }));
}

async function mutate(operation, input, photo) {
  const form = new FormData();
  form.append('command', JSON.stringify({ operation, input }));
  if (photo) form.append('photo', photo);
  const response = await call('admin-catalog', { method: 'POST', signedIn: true, body: form });
  assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
  return (await response.json()).data;
}

try {
  const initial = await call('catalog');
  assert.equal(initial.status, 200);
  assert.ok((await initial.json()).items.length > 0);
  assert.equal((await call('admin-orders')).status, 401);
  assert.equal((await call('admin-catalog', { method: 'POST' })).status, 401);
  assert.equal((await call('login', { method: 'POST', source: 'https://example.org', body: { email, password } })).status, 403);

  await provisionAdmin(email, password);
  assert.equal((await call('login', { method: 'POST', body: { email, password: 'incorrect' } })).status, 401);
  const signedIn = await call('login', { method: 'POST', body: { email, password } });
  assert.equal(signedIn.status, 200);
  cookie = signedIn.headers.get('set-cookie').split(';')[0];
  assert.match(signedIn.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);

  const meal = await mutate('createCategory', { nameTa: 'சோதனை உணவு', nameEn: 'Test Meal' });
  await mutate('updateCategory', { id: meal.id, dishGroups: [{ id: 'main', nameTa: 'முக்கிய உணவு' }] });
  const photo = new File([Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')],
    'test.gif', { type: 'image/gif' });
  const dish = await mutate('createFoodItem', {
    nameTa: 'சோதனை இட்லி',
    mealAssignments: [{ categoryId: meal.id, dishRole: 'main' }, { categoryId: 'cat_sample_dinner', dishRole: 'side' }],
  }, photo);
  uploadedPhotos.push(dish.imageRef.split('/').at(-1).split('.')[0]);
  const delivery = await fetch(dish.imageRef, { signal: AbortSignal.timeout(10_000) });
  assert.equal(delivery.status, 200);
  assert.match(delivery.headers.get('content-type'), /^image/);
  const edited = await mutate('updateFoodItem', { id: dish.id, nameTa: 'சோதனை நெய் இட்லி' });
  assert.equal(edited.imageRef, dish.imageRef);
  const { items } = await (await call('catalog')).json();
  assert.equal(items.filter((item) => item.nameTa === edited.nameTa).length, 2);

  const importMeal = { id: 'cat_device_copy', nameTa: 'சாதன உணவு', nameEn: 'Device Menu' };
  await mutate('importCategory', importMeal);
  const importFood = {
    id: 'item_device_copy', nameTa: 'சாதன இட்லி',
    mealAssignments: [{ categoryId: importMeal.id, dishRole: 'main' }],
  };
  const imported = await mutate('importFoodItem', importFood, photo);
  assert.equal(imported.id, importFood.id);
  uploadedPhotos.push(imported.imageRef.split('/').at(-1).split('.')[0]);
  assert.equal(await mutate('importFoodItem', importFood, photo), undefined);
  const merged = await (await call('catalog')).json();
  assert.equal(merged.items.filter((item) => item.nameTa === importFood.nameTa).length, 1);
  assert.equal(merged.items.find((item) => item.nameTa === importFood.nameTa).imageRef, imported.imageRef);

  const id = `order_${randomUUID()}`;
  const owner = randomBytes(32).toString('hex');
  const createdAt = new Date().toISOString();
  const order = {
    id, orderNumber: `RK-261209-001-${id.slice(-12).toUpperCase()}`, createdAt, updatedAt: createdAt,
    customer: {
      customerName: 'Synthetic customer', phoneNumber: '9876543210', ceremonyType: 'Test event',
      eventDate: '2027-05-15', eventLocation: 'Test venue', additionalNotes: '', service: { type: 'contract', guestCount: 150 },
    },
    selectedFoodIds: [items.find((item) => item.categoryId === meal.id).id, ...items.slice(0, 2).map((item) => item.id)],
  };
  const send = (order, ownerId = owner, expectedUpdatedAt) =>
    call('order', { method: 'POST', body: { order, owner: ownerId, expectedUpdatedAt } });
  assert.equal((await send({ ...order, selectedFoodIds: order.selectedFoodIds.slice(0, 2) })).status, 400);
  assert.equal((await send(order)).status, 201);
  assert.equal((await call('order-detail', { method: 'POST', body: { id, owner } })).status, 200);
  assert.equal((await call('order-detail', { method: 'POST', body: { id, owner: randomBytes(32).toString('hex') } })).status, 404);
  assert.equal((await call('signup', { method: 'POST', body: { email: 'another@example.com', password } })).status, 401);
  assert.equal((await send(order)).status, 200);
  assert.equal((await send(order, randomBytes(32).toString('hex'))).status, 404);
  const update = { ...order, updatedAt: new Date(Date.parse(createdAt) + 1).toISOString(),
    customer: { ...order.customer, service: { type: 'labour' } } };
  assert.equal((await send(update, owner, createdAt)).status, 200);
  const list = await call('admin-orders', { signedIn: true });
  assert.equal(list.status, 200);
  const { orders } = await list.json();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].customer.service.type, 'labour');
  assert.ok(orders[0].selectedFoodSnapshots.some((item) => item.imageRef === dish.imageRef));

  await mutate('deleteCategory', meal.id);
  const retained = await (await call('catalog')).json();
  assert.equal(retained.items.filter((item) => item.nameTa === edited.nameTa).length, 1);
  assert.equal((await call('admin-orders', { method: 'DELETE', signedIn: true, extra: `&id=${id}` })).status, 200);
  assert.equal((await send(order)).status, 410);
  assert.equal((await call('logout', { method: 'POST', signedIn: true })).status, 200);
  assert.equal((await call('admin-orders', { signedIn: true })).status, 401);
  console.log('Live Atlas and Cloudinary passed catalog edits, photo delivery, authentication, order retries and privacy checks.');
} catch (error) {
  console.error(error?.stack ?? 'Cloud app check failed.');
  process.exitCode = 1;
} finally {
  for (const uploadedPhoto of uploadedPhotos.filter((id) => /^kotti-food-[a-f0-9-]{36}$/.test(id))) {
    try { await getCloudinaryClient().uploader.destroy(uploadedPhoto, { resource_type: 'image', invalidate: true }); }
    catch { console.error('Test photo cleanup failed.', uploadedPhoto); process.exitCode = 1; }
  }
  for (const name of ['orders', 'catalog', 'sessions', 'admins', 'rate_limits']) {
    try { await cloudCollection(name).drop(); }
    catch (error) { if (error?.code !== 26) { console.error('Test collection cleanup failed.', name); process.exitCode = 1; } }
  }
  process.exit(process.exitCode ?? 0);
}
