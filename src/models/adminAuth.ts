export interface AdminCredentialRecord {
  version: 1;
  algorithm: 'PBKDF2-SHA256';
  iterations: number;
  saltHex: string;
  hashHex: string;
  hint?: string;
  email?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminLockoutState {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

export interface AdminSessionState {
  isAuthenticated: boolean;
  authenticatedAt: string | null;
}

export interface AdminAuthResult {
  ok: boolean;
  errorMessage?: string;
  remainingLockoutSeconds?: number;
}
