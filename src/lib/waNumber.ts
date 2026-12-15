/** Normalize an Indonesian WhatsApp number to international digits only, e.g. 0812-3456 → 628123456. */
export function normalizeWaNumber(value: string | null | undefined): string {
  const digits = String(value ?? "").replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

/** True when the normalized number looks like a usable Indonesian WhatsApp number. */
export function isValidWaNumber(value: string | null | undefined): boolean {
  return /^62\d{8,13}$/.test(normalizeWaNumber(value));
}

/**
 * Pick the WhatsApp target for an order: the store's real number first,
 * then the admin default/demo number when the store has none (e.g. seed data).
 */
export function resolveOrderWaTarget(
  storeWhatsapp: string | null | undefined,
  defaultWhatsapp: string | null | undefined
): string {
  const storeNumber = normalizeWaNumber(storeWhatsapp);
  if (/^62\d{8,13}$/.test(storeNumber)) return storeNumber;
  return normalizeWaNumber(defaultWhatsapp);
}
