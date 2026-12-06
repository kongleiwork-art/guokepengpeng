const PENDING_NFC_STORAGE_KEY = 'nutshell_pending_nfc_alias';
const NFC_ALIAS_PATTERN = /^[a-z0-9_-]{2,64}$/i;

export function normalizePendingNfcAlias(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return NFC_ALIAS_PATTERN.test(trimmed) ? trimmed.toLowerCase() : null;
}

export function getPendingNfcAlias(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return normalizePendingNfcAlias(window.sessionStorage.getItem(PENDING_NFC_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function setPendingNfcAlias(raw: string | null | undefined): string | null {
  const clean = normalizePendingNfcAlias(raw);
  if (typeof window === 'undefined') return clean;
  try {
    if (clean) {
      window.sessionStorage.setItem(PENDING_NFC_STORAGE_KEY, clean);
    } else {
      window.sessionStorage.removeItem(PENDING_NFC_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
  return clean;
}

export function clearPendingNfcAlias(): void {
  setPendingNfcAlias(null);
}
