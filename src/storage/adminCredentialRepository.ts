import { getLocalDbDriver } from '../db/createDatabase';
import type { DbResult, LocalDbDriver } from '../db/dbDriver';
import { DB_STORES } from '../db/schema';
import type { AdminCredentialRecord, AdminLockoutState } from '../models/adminAuth';

const DEFAULT_LOCKOUT_STATE: AdminLockoutState = {
  failedAttempts: 0,
  lockedUntilMs: null,
};

interface MetaRow<T> {
  key: string;
  value: T;
}

const META_KEYS = {
  ADMIN_CREDENTIAL: 'admin_credential',
  ADMIN_LOCKOUT: 'admin_lockout',
} as const;

export class AdminCredentialRepository {
  constructor(private readonly db: LocalDbDriver = getLocalDbDriver()) {}

  async getCredential(): Promise<DbResult<AdminCredentialRecord | null>> {
    const res = await this.db.getByKey<MetaRow<unknown>>(
      DB_STORES.SYSTEM_META,
      META_KEYS.ADMIN_CREDENTIAL
    );
    if (!res.ok) {
      return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    }
    if (!res.data) {
      return { ok: true, data: null };
    }
    const record = res.data.value as Partial<AdminCredentialRecord> | null;
    const iterations = record?.iterations;
    if (
      record?.version !== 1 ||
      record.algorithm !== 'PBKDF2-SHA256' ||
      typeof iterations !== 'number' || !Number.isSafeInteger(iterations) || iterations <= 0 || iterations > 2_000_000 ||
      typeof record.saltHex !== 'string' || !/^[0-9a-f]{32}$/.test(record.saltHex) ||
      typeof record.hashHex !== 'string' || !/^[0-9a-f]{64}$/.test(record.hashHex) ||
      (record.email !== undefined && typeof record.email !== 'string')
    ) {
      return {
        ok: false,
        errorCode: 'TRANSACTION_ERROR',
        errorMessage: 'நிர்வாகி பாதுகாப்புத் தகவல் சிதைந்துள்ளது.',
      };
    }
    return { ok: true, data: record as AdminCredentialRecord };
  }

  async saveCredential(record: AdminCredentialRecord): Promise<DbResult<void>> {
    const res = await this.db.add(DB_STORES.SYSTEM_META, {
      key: META_KEYS.ADMIN_CREDENTIAL,
      value: record,
    });
    if (!res.ok) return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    return { ok: true };
  }

  async clearCredential(): Promise<DbResult<void>> {
    return this.db.applyBatch([
      { type: 'delete', store: DB_STORES.SYSTEM_META, key: META_KEYS.ADMIN_LOCKOUT },
      { type: 'delete', store: DB_STORES.SYSTEM_META, key: META_KEYS.ADMIN_CREDENTIAL },
    ]);
  }

  async getLockoutState(): Promise<DbResult<AdminLockoutState>> {
    const res = await this.db.getByKey<MetaRow<Partial<AdminLockoutState>>>(
      DB_STORES.SYSTEM_META,
      META_KEYS.ADMIN_LOCKOUT
    );
    if (!res.ok) return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    if (!res.data) return { ok: true, data: { ...DEFAULT_LOCKOUT_STATE } };
    const { failedAttempts, lockedUntilMs } = res.data.value ?? {};
    if (typeof failedAttempts !== 'number' || !Number.isSafeInteger(failedAttempts) || failedAttempts < 0 ||
        (lockedUntilMs !== null && (typeof lockedUntilMs !== 'number' || !Number.isSafeInteger(lockedUntilMs)))) {
      return { ok: false, errorCode: 'TRANSACTION_ERROR' };
    }
    return { ok: true, data: { failedAttempts, lockedUntilMs } };
  }

  async saveLockoutState(state: AdminLockoutState): Promise<DbResult<void>> {
    const res = await this.db.put(DB_STORES.SYSTEM_META, {
      key: META_KEYS.ADMIN_LOCKOUT,
      value: state,
    });
    if (!res.ok) return { ok: false, errorCode: res.errorCode, errorMessage: res.errorMessage };
    return { ok: true };
  }

  async clearLockoutState(): Promise<DbResult<void>> {
    return this.db.delete(DB_STORES.SYSTEM_META, META_KEYS.ADMIN_LOCKOUT);
  }
}

export const defaultAdminCredentialRepository = new AdminCredentialRepository();
