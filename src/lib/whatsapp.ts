export const WHATSAPP_LGPD_NOTICE =
  "Seu número não é compartilhado com terceiros e serve apenas para suporte e comunicados do Creative Life.";

export const WHATSAPP_INVALID_ERROR =
  "Informe um WhatsApp válido com DDD (10 ou 11 dígitos).";

const REPEATED_DIGITS_RE = /^(\d)\1+$/;

/**
 * Strips non-digits and removes leading Brazil country code (55) ONLY when
 * raw starts with "+55" or options.stripCountryCode is true (preventing DDD 55 from being eaten while typing).
 * Returns up to 11 local Brazilian digits (DDD + number).
 */
export function extractBrazilWhatsappDigits(
  raw: string,
  options?: { stripCountryCode?: boolean }
): string {
  const digitsOnly = raw.replace(/\D/g, "");
  const shouldStrip55 =
    options?.stripCountryCode === true || raw.trim().startsWith("+55");

  if (
    shouldStrip55 &&
    digitsOnly.startsWith("55") &&
    (digitsOnly.length === 12 || digitsOnly.length === 13)
  ) {
    return digitsOnly.slice(2, 13);
  }
  return digitsOnly.slice(0, 11);
}

/**
 * Live Brazilian phone mask:
 * - Up to 10 digits: (XX) XXXX-XXXX
 * - 11 digits: (XX) XXXXX-XXXX
 */
export function formatBrazilWhatsappMask(
  raw: string,
  options?: { stripCountryCode?: boolean }
): string {
  const digits = extractBrazilWhatsappDigits(raw, options);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

/**
 * Validates a Brazilian WhatsApp number:
 * - Exactly 10 or 11 local digits
 * - Valid Brazilian DDD (11..99, neither digit 0)
 * - Rejects repeated single-digit placeholders (e.g. 11111111111)
 */
export function isValidBrazilWhatsapp(
  raw: string,
  options?: { stripCountryCode?: boolean }
): boolean {
  const localDigits = extractBrazilWhatsappDigits(raw, options);
  if (localDigits.length !== 10 && localDigits.length !== 11) {
    return false;
  }
  if (REPEATED_DIGITS_RE.test(localDigits)) {
    return false;
  }
  const ddd = Number(localDigits.slice(0, 2));
  if (ddd < 11 || ddd > 99 || ddd % 10 === 0) {
    return false;
  }
  return true;
}

/**
 * Normalizes a valid Brazilian WhatsApp number to digits-only with country code 55
 * (e.g. "5561999998888"). Returns null if invalid.
 */
export function normalizeWhatsappToE164Digits(raw: string): string | null {
  const opts = { stripCountryCode: true };
  if (!isValidBrazilWhatsapp(raw, opts)) return null;
  const localDigits = extractBrazilWhatsappDigits(raw, opts);
  return `55${localDigits}`;
}

/**
 * Formats a stored normalized WhatsApp number ("5561999998888") for UI display ("(61) 99999-8888").
 */
export function formatStoredWhatsappForDisplay(
  stored: string | null | undefined
): string {
  if (!stored) return "";
  return formatBrazilWhatsappMask(stored, { stripCountryCode: true });
}
