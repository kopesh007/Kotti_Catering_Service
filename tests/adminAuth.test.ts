import { describe, expect, it } from 'vitest';
import { MemoryDbDriver } from '../src/db/memoryDbDriver';
import { DB_STORES } from '../src/db/schema';
import { TA } from '../src/i18n/ta';
import {
  AdminAuthService,
  MAX_FAILED_ATTEMPTS,
} from '../src/services/adminAuthService';
import { derivePbkdf2HashHex } from '../src/services/cryptoUtils';
import { AdminCredentialRepository } from '../src/storage/adminCredentialRepository';

describe('AdminAuthService local DB access control', () => {
  it('sets up first admin with salted PBKDF2 hash and never stores plaintext passcode', async () => {
    const db = new MemoryDbDriver();
    const auth = new AdminAuthService(new AdminCredentialRepository(db));

    expect(await auth.hasConfiguredAdmin()).toBe(false);

    const shortFail = await auth.setupFirstAdmin('123', '123');
    expect(shortFail.ok).toBe(false);
    expect(shortFail.errorMessage).toBe(TA.admin.errors.pinTooShort);

    const mismatchFail = await auth.setupFirstAdmin('kotti123', 'kotti999');
    expect(mismatchFail.ok).toBe(false);
    expect(mismatchFail.errorMessage).toBe(TA.admin.errors.pinMismatch);

    const okSetup = await auth.setupFirstAdmin('kotti2026', 'kotti2026', 'கடை பின்');
    expect(okSetup.ok).toBe(true);
    expect(await auth.hasConfiguredAdmin()).toBe(true);
    expect(await auth.getRecoveryHint()).toBe('கடை பின்');

    const storedRows = await db.getAll<unknown>(DB_STORES.SYSTEM_META);
    const serialized = JSON.stringify(storedRows.data ?? []);
    expect(serialized).not.toContain('kotti2026');
    expect(serialized).toContain('PBKDF2-SHA256');
    expect(serialized).toContain('"iterations":600000');

    const validLogin = await auth.verifyPasscode('kotti2026');
    expect(validLogin.ok).toBe(true);
  });

  it('verifies both account fields and prevents replacing the first account through setup', async () => {
    const db = new MemoryDbDriver();
    const auth = new AdminAuthService(new AdminCredentialRepository(db));
    const [first, second] = await Promise.all([
      auth.setupFirstAdmin('secure-kotti', 'secure-kotti', undefined, ' Admin@Kotti.in '),
      auth.setupFirstAdmin('secure-kotti', 'secure-kotti', undefined, 'admin@kotti.in'),
    ]);
    expect([first, second].filter((result) => result.ok)).toHaveLength(1);
    expect(await auth.getLocalAccountMode()).toBe('email');
    expect((await auth.verifyPasscode('secure-kotti', Date.now(), 'other@kotti.in')).ok).toBe(false);
    expect((await auth.verifyPasscode('wrong-kotti', Date.now(), 'admin@kotti.in')).ok).toBe(false);
    expect((await auth.verifyPasscode('secure-kotti', Date.now(), 'ADMIN@kotti.in')).ok).toBe(true);
  });

  it('locks out after repeated failed attempts and supports local revocation', async () => {
    const db = new MemoryDbDriver();
    const auth = new AdminAuthService(new AdminCredentialRepository(db));

    await auth.setupFirstAdmin('secret99', 'secret99');

    const baseTime = 1_700_000_000_000;
    const otherTab = new AdminAuthService(new AdminCredentialRepository(db));
    const attempts = await Promise.all(Array.from({ length: MAX_FAILED_ATTEMPTS }, (_, index) =>
      (index % 2 ? auth : otherTab).verifyPasscode('wrongpass', baseTime),
    ));
    expect(attempts.every((result) => !result.ok)).toBe(true);

    const lockedAttempt = await auth.verifyPasscode('secret99', baseTime + 1000);
    expect(lockedAttempt.ok).toBe(false);
    expect(lockedAttempt.errorMessage).toBe(TA.admin.errors.lockedOut);
    expect((lockedAttempt.remainingLockoutSeconds ?? 0) > 0).toBe(true);

    const afterCooldown = await auth.verifyPasscode('secret99', baseTime + 35_000);
    expect(afterCooldown.ok).toBe(true);

    const revokeRes = await auth.revokeLocalAdminCredential();
    expect(revokeRes.ok).toBe(true);
    expect(await auth.hasConfiguredAdmin()).toBe(false);
  });

  it('accepts older passcodes and surfaces a lockout-storage failure', async () => {
    const db = new MemoryDbDriver();
    const repo = new AdminCredentialRepository(db);
    const auth = new AdminAuthService(repo);
    const saltHex = '0123456789abcdef0123456789abcdef';
    const timestamp = new Date().toISOString();
    await repo.saveCredential({
      version: 1,
      algorithm: 'PBKDF2-SHA256',
      saltHex,
      hashHex: await derivePbkdf2HashHex('123456', saltHex, 100_000),
      iterations: 100_000,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    expect(await auth.getLocalAccountMode()).toBe('legacy');
    expect((await auth.verifyPasscode('123456')).ok).toBe(true);

    await db.put(DB_STORES.SYSTEM_META, { key: 'admin_lockout', value: { failedAttempts: -1 } });
    expect(await auth.verifyPasscode('123456')).toEqual({ ok: false, errorMessage: TA.admin.accountSetupFailed });
  });
});
