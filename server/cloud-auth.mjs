import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cloudCollection } from './cloud-store.mjs';

const derive = promisify(scrypt);
const ADMIN_ID = 'admin@kotti';
const COOKIE = 'kotti_admin';
const SESSION_SECONDS = 8 * 60 * 60;
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
let indexes;

function sessionCookie(token, request, age = SESSION_SECONDS) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`;
}

function readSession(request) {
  const token = request.headers.get('cookie')?.match(/(?:^|;\s*)kotti_admin=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token ? hashToken(token) : null;
}

async function ensureIndexes() {
  indexes ??= Promise.all([
    cloudCollection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    cloudCollection('rate_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]).catch((error) => { indexes = undefined; throw error; });
  await indexes;
}

export async function allowAttempt(request, kind, limit, windowSeconds) {
  await ensureIndexes();
  const address = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = hashToken(`${kind}:${address}:${bucket}`);
  const limits = cloudCollection('rate_limits');
  const change = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * windowSeconds * 1000) } };
  let state;
  try {
    state = await limits.findOneAndUpdate({ _id: key }, change, { upsert: true, returnDocument: 'after' });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    state = await limits.findOneAndUpdate({ _id: key }, change, { returnDocument: 'after' });
  }
  return Boolean(state && state.count <= limit);
}

export async function getAdmin(request) {
  const id = readSession(request);
  if (!id) return null;
  const session = await cloudCollection('sessions').findOne({ _id: id, email: ADMIN_ID, expiresAt: { $gt: new Date() } });
  return session?.email ?? null;
}

export async function loginAdmin(request, { email, password }) {
  if (!(await allowAttempt(request, 'admin-login', 8, 600))) return { status: 429 };
  if (email !== ADMIN_ID) return { status: 401 };
  const account = await cloudCollection('admins').findOne({ _id: email });
  const hash = await derive(password, account?.salt ?? '00000000000000000000000000000000', 64, { N: 32768, maxmem: 64 * 1024 * 1024 });
  if (!account || !timingSafeEqual(hash, Buffer.from(account.hash, 'hex'))) return { status: 401 };

  const sessions = cloudCollection('sessions');
  const previous = readSession(request);
  if (previous) await sessions.deleteOne({ _id: previous });

  const token = randomBytes(32).toString('hex');
  await sessions.insertOne({
    _id: hashToken(token), email, expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000),
  });
  return { status: 200, cookie: sessionCookie(token, request) };
}

export async function logoutAdmin(request) {
  const id = readSession(request);
  if (id) await cloudCollection('sessions').deleteOne({ _id: id });
  return sessionCookie('', request, 0);
}

// The integration check provisions this account only in its isolated test namespace.
export async function provisionAdmin(email, password) {
  if (email !== ADMIN_ID || !/^qa_[a-f0-9]+_$/.test(process.env.KOTTI_COLLECTION_PREFIX ?? '')) {
    throw new Error('Admin creation is restricted to isolated tests.');
  }
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 });
  await cloudCollection('admins').insertOne({ _id: email, salt, hash: hash.toString('hex') });
}
