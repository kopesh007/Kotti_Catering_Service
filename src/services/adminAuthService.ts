import { TA } from '../i18n/ta';
import type { AdminAuthResult, AdminCredentialRecord } from '../models/adminAuth';
import { nowIsoString } from '../models/common';
import {
  AdminCredentialRepository,
  defaultAdminCredentialRepository,
} from '../storage/adminCredentialRepository';
import {
  constantTimeHexEquals,
  derivePbkdf2HashHex,
  generateSaltHex,
  isWebCryptoAvailable,
  PBKDF2_ITERATIONS,
} from './cryptoUtils';

export const MIN_ADMIN_PASSCODE_LENGTH = 6;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30_000;

let pendingAuth: Promise<unknown> = Promise.resolve();

async function withAuthLock(action: () => Promise<AdminAuthResult>): Promise<AdminAuthResult> {
  const locks = globalThis.navigator?.locks;
  if (locks) return locks.request('kotti-admin-auth', action);
  const result = pendingAuth.then(action);
  pendingAuth = result.catch(() => undefined);
  return result;
}

export class AdminAuthService {
  constructor(
    private readonly repo: AdminCredentialRepository = defaultAdminCredentialRepository
  ) {}

  async getLocalAccountMode(): Promise<'setup' | 'email' | 'legacy' | 'error'> {
    const result = await this.repo.getCredential();
    if (!result.ok) return 'error';
    if (!result.data) return 'setup';
    return result.data.email ? 'email' : 'legacy';
  }

  async hasConfiguredAdmin(): Promise<boolean> {
    const res = await this.repo.getCredential();
    return Boolean(res.ok && res.data);
  }

  async getRecoveryHint(): Promise<string | undefined> {
    const res = await this.repo.getCredential();
    return res.ok ? res.data?.hint : undefined;
  }

  async setupFirstAdmin(
    passcode: string,
    confirmPasscode: string,
    hint?: string,
    email?: string
  ): Promise<AdminAuthResult> {
    const trimmed = passcode.trim();
    if (trimmed.length < MIN_ADMIN_PASSCODE_LENGTH) {
      return { ok: false, errorMessage: TA.admin.errors.pinTooShort };
    }
    if (trimmed !== confirmPasscode.trim()) {
      return { ok: false, errorMessage: TA.admin.errors.pinMismatch };
    }
    if (!isWebCryptoAvailable()) {
      return { ok: false, errorMessage: TA.admin.errors.cryptoUnavailable };
    }

    const existing = await this.repo.getCredential();
    if (!existing.ok) return { ok: false, errorMessage: TA.admin.accountSetupFailed };
    if (existing.data) return { ok: false, errorMessage: TA.admin.accountAlreadyExists };
    const saltHex = generateSaltHex(16);
    let hashHex: string;
    try {
      hashHex = await derivePbkdf2HashHex(trimmed, saltHex, PBKDF2_ITERATIONS);
    } catch {
      return { ok: false, errorMessage: TA.admin.errors.cryptoUnavailable };
    }
    const now = nowIsoString();

    const record: AdminCredentialRecord = {
      version: 1,
      algorithm: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      saltHex,
      hashHex,
      email: email?.trim().toLowerCase(),
      hint: hint?.trim() ? hint.trim() : undefined,
      createdAt: now,
      updatedAt: now,
    };

    const saveRes = await this.repo.saveCredential(record);
    if (!saveRes.ok) {
      return { ok: false, errorMessage: saveRes.errorMessage };
    }

    return { ok: true };
  }

  verifyPasscode(passcode: string, nowMs?: number, email?: string): Promise<AdminAuthResult> {
    return withAuthLock(() => this.verifyWithLock(passcode, nowMs, email))
      .catch(() => ({ ok: false, errorMessage: TA.admin.accountSetupFailed }));
  }

  private async verifyWithLock(passcode: string, suppliedTime?: number, email?: string): Promise<AdminAuthResult> {
    const lockoutResult = await this.repo.getLockoutState();
    if (!lockoutResult.ok || !lockoutResult.data) return { ok: false, errorMessage: TA.admin.accountSetupFailed };
    const currentLockout = lockoutResult.data;
    const nowMs = suppliedTime ?? Date.now();
    if (currentLockout.lockedUntilMs && currentLockout.lockedUntilMs > nowMs) {
      return {
        ok: false,
        errorMessage: TA.admin.errors.lockedOut,
        remainingLockoutSeconds: Math.ceil((currentLockout.lockedUntilMs - nowMs) / 1000),
      };
    }

    const trimmed = passcode.trim();
    if (!trimmed) {
      return { ok: false, errorMessage: TA.admin.errors.pinRequired };
    }

    const credRes = await this.repo.getCredential();
    if (!credRes.ok) {
      return { ok: false, errorMessage: credRes.errorMessage };
    }
    if (!credRes.data) {
      return { ok: false, errorMessage: TA.admin.errors.noCredentialConfigured };
    }

    if (!isWebCryptoAvailable()) {
      return { ok: false, errorMessage: TA.admin.errors.cryptoUnavailable };
    }

    const candidateHash = await derivePbkdf2HashHex(
      trimmed,
      credRes.data.saltHex,
      credRes.data.iterations
    );

    const passwordMatches = constantTimeHexEquals(candidateHash, credRes.data.hashHex);
    const emailMatches = !credRes.data.email || credRes.data.email === email?.trim().toLowerCase();
    if (passwordMatches && emailMatches) {
      if (!currentLockout.failedAttempts) return { ok: true };
      const cleared = await this.repo.clearLockoutState();
      return cleared.ok ? { ok: true } : { ok: false, errorMessage: TA.admin.accountSetupFailed };
    }

    const baseFailures =
      currentLockout.lockedUntilMs && currentLockout.lockedUntilMs <= nowMs
        ? 0
        : currentLockout.failedAttempts;
    const nextFailures = baseFailures + 1;

    const shouldLock = nextFailures >= MAX_FAILED_ATTEMPTS;
    const stored = await this.repo.saveLockoutState({
      failedAttempts: nextFailures,
      lockedUntilMs: shouldLock ? (suppliedTime ?? Date.now()) + LOCKOUT_DURATION_MS : null,
    });
    if (!stored.ok) return { ok: false, errorMessage: TA.admin.accountSetupFailed };
    return shouldLock
      ? { ok: false, errorMessage: TA.admin.errors.lockedOut, remainingLockoutSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000) }
      : { ok: false, errorMessage: TA.admin.errors.invalidCredentials };
  }

  revokeLocalAdminCredential(): Promise<AdminAuthResult> {
    return withAuthLock(async () => {
      const result = await this.repo.clearCredential();
      return result.ok ? { ok: true } : { ok: false, errorMessage: result.errorMessage };
    }).catch(() => ({ ok: false, errorMessage: TA.admin.accountSetupFailed }));
  }
}

export const defaultAdminAuthService = new AdminAuthService();
