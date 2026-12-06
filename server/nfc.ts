import { db } from './db.ts';
import { DEMO_DOLL_SEEDS } from './data/seed.ts';

export const NFC_ALIAS_PATTERN = /^[a-z0-9_-]{2,64}$/i;

export function normalizeNfcAlias(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return NFC_ALIAS_PATTERN.test(trimmed) ? trimmed.toLowerCase() : null;
}

export async function findNfcTarget(alias: string) {
  const cleanAlias = normalizeNfcAlias(alias);
  if (!cleanAlias) return undefined;
  return await db.prepare(
    `SELECT nt.alias, nt.doll_id AS dollId, nt.label
     FROM nfc_tags nt JOIN dolls d ON d.id = nt.doll_id
     WHERE LOWER(nt.alias) = ?
     UNION ALL
     SELECT id, id, name FROM dolls WHERE id = ?
     LIMIT 1`
  ).get(cleanAlias, alias.trim()) as { alias: string; dollId: string; label: string } | undefined;
}

export function findSeedNfcTarget(alias: string) {
  const cleanAlias = normalizeNfcAlias(alias);
  if (!cleanAlias) return undefined;
  const seed = DEMO_DOLL_SEEDS.find((doll) => doll.nfcAlias === cleanAlias || doll.id === alias.trim());
  return seed ? { alias: seed.nfcAlias, dollId: seed.id, label: seed.name } : undefined;
}

export function nfcChatPath(dollId: string, alias: string) {
  return `/d/${encodeURIComponent(dollId)}/chat?entry=nfc&alias=${encodeURIComponent(alias)}`;
}

export function nfcActivatePath(alias: string) {
  return `/activate/${encodeURIComponent(alias.toLowerCase())}`;
}
