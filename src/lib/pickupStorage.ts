import { generateIdempotencyKey } from './api';
import type { PickupOrder } from './types';

const DRAFT_STORAGE_KEY = 'nutshell_pickup_draft_v1';
const CARD_MAP_STORAGE_KEY = 'nutshell_pickup_card_map_v1';
const PENDING_DRAFT_TTL_MS = 30 * 60 * 1000;
const MAX_CARD_MAP_ENTRIES = 60;

interface DraftPickupRecord {
  signature: string;
  idempotencyKey: string;
  orderId: string | null;
  updatedAt: number;
}

interface CardPickupEntry {
  orderId: string | null;
  idempotencyKey?: string;
  updatedAt: number;
}

type CardPickupMap = Record<string, CardPickupEntry | string>;

let memoryDraftRecord: DraftPickupRecord | null = null;
let memoryCardMap: CardPickupMap = {};

type PickupSyncListener = (order: PickupOrder | null) => void;
const syncListeners = new Map<string, Set<PickupSyncListener>>();

function canUseLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readDraftRecord(): DraftPickupRecord | null {
  if (canUseLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) {
        memoryDraftRecord = null;
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<DraftPickupRecord> | null;
      if (parsed && typeof parsed === 'object') {
        const record: DraftPickupRecord = {
          signature: typeof parsed.signature === 'string' ? parsed.signature : '',
          idempotencyKey: typeof parsed.idempotencyKey === 'string' ? parsed.idempotencyKey : '',
          orderId:
            typeof parsed.orderId === 'string' && parsed.orderId.trim()
              ? parsed.orderId.trim()
              : null,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        };
        memoryDraftRecord = record;
        return record;
      }
    } catch {
      // Fallback to in-memory record when storage is unavailable or corrupted.
    }
  }
  return memoryDraftRecord;
}

function writeDraftRecord(record: DraftPickupRecord | null): void {
  memoryDraftRecord = record;
  if (!canUseLocalStorage()) return;
  try {
    if (record) {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(record));
    } else {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors; in-memory fallback remains active.
  }
}

function readCardMap(): CardPickupMap {
  if (canUseLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(CARD_MAP_STORAGE_KEY);
      if (!raw) {
        memoryCardMap = {};
        return {};
      }
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        memoryCardMap = parsed as CardPickupMap;
        return { ...memoryCardMap };
      }
    } catch {
      // Fallback to in-memory map.
    }
  }
  return { ...memoryCardMap };
}

function writeCardMap(map: CardPickupMap): void {
  const entries = Object.entries(map);
  let nextMap: CardPickupMap = map;
  if (entries.length > MAX_CARD_MAP_ENTRIES) {
    entries.sort(([, a], [, b]) => {
      const timeA = typeof a === 'object' && a ? a.updatedAt ?? 0 : 0;
      const timeB = typeof b === 'object' && b ? b.updatedAt ?? 0 : 0;
      return timeB - timeA;
    });
    nextMap = Object.fromEntries(entries.slice(0, MAX_CARD_MAP_ENTRIES));
  }
  memoryCardMap = nextMap;
  if (!canUseLocalStorage()) return;
  try {
    if (Object.keys(nextMap).length === 0) {
      window.localStorage.removeItem(CARD_MAP_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CARD_MAP_STORAGE_KEY, JSON.stringify(nextMap));
    }
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Returns the persisted draft idempotency key for the given material signature,
 * or creates and persists a new key synchronously BEFORE calling createPickupOrder.
 */
export function getOrCreateDraftPickupKey(signature: string): string {
  const existing = readDraftRecord();
  if (existing && existing.signature === signature && existing.idempotencyKey) {
    return existing.idempotencyKey;
  }
  const idempotencyKey = generateIdempotencyKey('pickup');
  writeDraftRecord({
    signature,
    idempotencyKey,
    orderId: null,
    updatedAt: Date.now(),
  });
  return idempotencyKey;
}

export function getSavedDraftPickupOrderId(): string | null {
  return readDraftRecord()?.orderId ?? null;
}

export function saveDraftPickupOrderId(orderId: string | null): void {
  const normalized = orderId?.trim() || null;
  const existing = readDraftRecord();
  if (existing) {
    writeDraftRecord({
      ...existing,
      orderId: normalized,
      updatedAt: Date.now(),
    });
    return;
  }
  if (normalized) {
    writeDraftRecord({
      signature: '',
      idempotencyKey: '',
      orderId: normalized,
      updatedAt: Date.now(),
    });
  }
}

export function clearDraftPickupRecord(): void {
  writeDraftRecord(null);
}

/**
 * True when a draft submit persisted an idempotency key recently but has not yet
 * saved an orderId (for example, when the mobile browser refreshed mid-flight).
 */
export function hasPendingDraftPickupKey(): boolean {
  const existing = readDraftRecord();
  if (!existing || !existing.idempotencyKey || existing.orderId) return false;
  return Date.now() - existing.updatedAt < PENDING_DRAFT_TTL_MS;
}

export function getSavedCardPickupOrderId(cardId: string): string | null {
  const cleanCardId = cardId.trim();
  if (!cleanCardId) return null;
  const map = readCardMap();
  const entry = map[cleanCardId];
  if (!entry) return null;
  if (typeof entry === 'string') return entry.trim() || null;
  return typeof entry.orderId === 'string' && entry.orderId.trim() ? entry.orderId.trim() : null;
}

export function saveCardPickupOrderId(cardId: string, orderId: string): void {
  const cleanCardId = cardId.trim();
  const cleanOrderId = orderId.trim();
  if (!cleanCardId || !cleanOrderId) return;
  const map = readCardMap();
  const existing = map[cleanCardId];
  const prevKey = typeof existing === 'object' && existing ? existing.idempotencyKey : undefined;
  map[cleanCardId] = {
    orderId: cleanOrderId,
    ...(prevKey ? { idempotencyKey: prevKey } : {}),
    updatedAt: Date.now(),
  };
  writeCardMap(map);
}

/**
 * Returns or synchronously persists a per-card idempotency key BEFORE calling
 * createPickupOrder in card detail mode.
 */
export function getOrCreateCardPickupKey(cardId: string): string {
  const cleanCardId = cardId.trim();
  if (!cleanCardId) return generateIdempotencyKey('pickup_card');
  const map = readCardMap();
  const existing = map[cleanCardId];
  if (typeof existing === 'object' && existing?.idempotencyKey) {
    return existing.idempotencyKey;
  }
  const idempotencyKey = generateIdempotencyKey('pickup_card');
  const existingOrderId =
    typeof existing === 'string' ? existing.trim() || null : existing?.orderId ?? null;
  map[cleanCardId] = {
    orderId: existingOrderId,
    idempotencyKey,
    updatedAt: Date.now(),
  };
  writeCardMap(map);
  return idempotencyKey;
}

export function clearCardPickupRecord(cardId: string): void {
  const cleanCardId = cardId.trim();
  if (!cleanCardId) return;
  const map = readCardMap();
  if (!(cleanCardId in map)) return;
  delete map[cleanCardId];
  writeCardMap(map);
}

export function emitPickupOrderSync(scope: string, order: PickupOrder | null): void {
  const listeners = syncListeners.get(scope);
  if (!listeners) return;
  for (const listener of listeners) {
    try {
      listener(order);
    } catch {
      // Isolate listener failures
    }
  }
}

export function subscribePickupOrderSync(scope: string, listener: PickupSyncListener): () => void {
  let listeners = syncListeners.get(scope);
  if (!listeners) {
    listeners = new Set();
    syncListeners.set(scope, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners?.delete(listener);
    if (listeners && listeners.size === 0) {
      syncListeners.delete(scope);
    }
  };
}
