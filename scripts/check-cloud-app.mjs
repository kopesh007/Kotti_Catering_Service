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

async function sendCatalogCommand(operation, input, photo, expectedVersion) {
  const form = new FormData();
  form.append('command', JSON.stringify({ operation, input, expectedVersion }));
  if (photo) form.append('photo', photo);
  return call('admin-catalog', { method: 'POST', signedIn: true, body: form });
}

async function mutate(operation, input, photo, expectedVersion) {
  const response = await sendCatalogCommand(operation, input, photo, expectedVersion);
  assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
  return (await response.json()).data;
}

async function adminCatalog() {
  const response = await call('admin-catalog', { signedIn: true });
  assert.equal(response.status, 200);
  const snapshot = await response.json();
  assert.ok(Number.isInteger(snapshot.version));
  return snapshot;
}

try {
  const initial = await call('catalog');
  assert.equal(initial.status, 200);
  const initialCatalog = await initial.json();
  assert.ok(initialCatalog.items.length > 0);
  assert.equal(initialCatalog.version, undefined);
  assert.equal((await call('admin-orders')).status, 401);
  assert.equal((await call('admin-catalog', { method: 'POST' })).status, 401);
  assert.equal((await call('login', { method: 'POST', source: 'https://example.org', body: { email, password } })).status, 403);

  await provisionAdmin(email, password);
  assert.equal((await call('login', { method: 'POST', body: { email, password: 'incorrect' } })).status, 401);
  const signedIn = await call('login', { method: 'POST', body: { email, password } });
  assert.equal(signedIn.status, 200);
  cookie = signedIn.headers.get('set-cookie').split(';')[0];
  assert.ok(signedIn.headers.get('set-cookie').includes('HttpOnly; SameSite=Strict'));
  const replacement = await call('login', { method: 'POST', signedIn: true, body: { email, password } });
  assert.equal(replacement.status, 200);
  assert.equal((await call('admin-orders', { signedIn: true })).status, 401);
  cookie = replacement.headers.get('set-cookie').split(';')[0];

  const noCommand = new FormData();
  noCommand.set('ignored', 'value');
  assert.equal((await call('admin-catalog', { method: 'POST', signedIn: true, body: noCommand })).status, 400);

  const photo = new File([Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')],
    'test.gif', { type: 'image/gif' });
  const meal = await mutate('createCategory', { nameTa: 'சோதனை உணவு', nameEn: 'Test Meal' }, photo);
  const trackPhoto = (url) => {
    assert.ok(url?.startsWith('https://res.cloudinary.com/'));
    uploadedPhotos.push(new URL(url).pathname.split('/').at(-1).split('.')[0]);
  };
  trackPhoto(meal.coverImageRef);
  const updatedMeal = await mutate('updateCategory', { id: meal.id, photoGroupId: 'main', dishGroups: [{ id: 'main', nameTa: 'முக்கிய உணவு' }] }, photo);
  trackPhoto(updatedMeal.dishGroups[0].imageRef);
  assert.equal(updatedMeal.coverImageRef, meal.coverImageRef);

  const { version: openedVersion } = await adminCatalog();
  await mutate('updateCategory', {
    id: meal.id,
    dishGroups: [
      { id: 'main', nameTa: 'Main dishes' },
      { id: 'special', nameTa: 'Special dishes' },
    ],
  }, undefined, openedVersion);
  for (const [operation, input] of [
    ['updateCategory', { id: meal.id, dishGroups: [{ id: 'main', nameTa: 'Main dishes' }] }],
    ['deleteCategory', meal.id],
  ]) {
    const stale = await sendCatalogCommand(operation, input, undefined, openedVersion);
    assert.equal(stale.status, 409);
    assert.equal((await stale.json()).errorCode, 'CONFLICT');
  }
  const freshCatalog = await adminCatalog();
  assert.equal(freshCatalog.version, openedVersion + 1);
  assert.ok(freshCatalog.categories.find(({ id }) => id === meal.id)?.dishGroups.some(({ id }) => id === 'special'));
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
  const { categories, items } = await (await call('catalog')).json();
  const publishedMeal = categories.find((category) => category.id === meal.id);
  assert.equal(publishedMeal.coverImageRef, meal.coverImageRef);
  assert.equal(publishedMeal.dishGroups[0].imageRef, updatedMeal.dishGroups[0].imageRef);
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
      eventDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), eventLocation: 'Test venue', additionalNotes: '', service: { type: 'contract', guestCount: 150 },
    },
    selectedFoodIds: [items.find((item) => item.categoryId === meal.id).id, ...items.slice(0, 2).map((item) => item.id)],
  };
  const send = (order, ownerId = owner, expectedUpdatedAt) =>
    call('order', { method: 'POST', body: { order, owner: ownerId, expectedUpdatedAt } });
  assert.equal((await send({ ...order, selectedFoodIds: order.selectedFoodIds.slice(0, 2) })).status, 400);
  assert.equal((await send({ ...order, customer: { ...order.customer, eventDate: '2000-01-01' } })).status, 400);
  const created = await send(order);
  assert.equal(created.status, 201);
  const createdOrder = (await created.json()).data;
  assert.equal((await call('order-detail', { method: 'POST', body: { id, owner } })).status, 200);
  assert.equal((await call('order-detail', { method: 'POST', body: { id, owner: randomBytes(32).toString('hex') } })).status, 404);
  assert.equal((await call('signup', { method: 'POST', body: { email: 'another@example.com', password } })).status, 401);
  assert.equal((await send(order)).status, 200);
  assert.equal((await send(order, randomBytes(32).toString('hex'))).status, 404);
  const update = { ...order, updatedAt: new Date(Date.parse(createdAt) + 1).toISOString(),
    customer: { ...order.customer, service: { type: 'labour' } } };
  const rival = { ...update, customer: { ...update.customer, additionalNotes: 'Competing update' } };
  const responses = await Promise.all([send(update, owner, createdOrder.updatedAt), send(rival, owner, createdOrder.updatedAt)]);
  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409]);
  const winner = responses[0].ok ? update : rival;
  const loser = responses[0].ok ? rival : update;
  const result = (await responses.find(({ ok }) => ok).json()).data;
  assert.ok(result.updatedAt > createdOrder.updatedAt);
  const retry = await send({ ...winner, updatedAt: new Date(Date.parse(createdAt) + 2).toISOString() },
    owner, createdOrder.updatedAt);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).data.updatedAt, result.updatedAt);
  const stale = await send(loser, owner, createdOrder.updatedAt);
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).errorCode, 'ORDER_CHANGED');
  const list = await call('admin-orders', { signedIn: true });
  assert.equal(list.status, 200);
  const { orders } = await list.json();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].customer.service.type, 'labour');
  assert.equal(orders[0].customer.additionalNotes, winner.customer.additionalNotes);
  assert.ok(orders[0].selectedFoodSnapshots.some((item) => item.imageRef === dish.imageRef));

  await mutate('deleteCategory', meal.id);
  const retained = await (await call('catalog')).json();
  assert.equal(retained.items.filter((item) => item.nameTa === edited.nameTa).length, 1);
  assert.equal((await call('admin-orders', { method: 'DELETE', signedIn: true, extra: `&id=${id}` })).status, 200);
  assert.equal((await send(order)).status, 410);
  assert.equal((await call('logout', { method: 'POST', signedIn: true })).status, 200);
  assert.equal((await call('admin-orders', { signedIn: true })).status, 401);
  console.log('Live Atlas and Cloudinary passed meal, dish-group and item photos, authentication, order dates, concurrent catalog and order edits, retries and privacy.');
} catch (error) {
  console.error(error?.stack ?? 'Cloud app check failed.');
  process.exitCode = 1;
} finally {
  for (const uploadedPhoto of uploadedPhotos.filter((id) => /^kotti-(?:food|meal|dish-group)-[a-f0-9-]{36}$/.test(id))) {
    try { await getCloudinaryClient().uploader.destroy(uploadedPhoto, { resource_type: 'image', invalidate: true }); }
    catch { console.error('Test photo cleanup failed.', uploadedPhoto); process.exitCode = 1; }
  }
  for (const name of ['orders', 'catalog', 'sessions', 'admins', 'rate_limits']) {
    try { await cloudCollection(name).drop(); }
    catch (error) { if (error?.code !== 26) { console.error('Test collection cleanup failed.', name); process.exitCode = 1; } }
  }
  process.exit(process.exitCode ?? 0);
}
