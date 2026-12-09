export type EntityId = string;

export interface Timestamped {
  createdAt: string;
  updatedAt: string;
}

export function createStableId(prefix: string): EntityId {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const timePart = Date.now().toString(36);
  return `${prefix}_${timePart}_${randomPart}`;
}

export function nowIsoString(): string {
  return new Date().toISOString();
}
