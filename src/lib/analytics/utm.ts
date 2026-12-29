const UTM_STORAGE_KEY = "cl_utm_source";
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const MAX_UTM_LENGTH = 120;

function sanitizeUtmValue(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(CONTROL_CHARS_RE, "").trim().slice(0, MAX_UTM_LENGTH);
  return cleaned.length > 0 ? cleaned : null;
}

export function captureUtmSourceFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = sanitizeUtmValue(params.get("utm_source"));
    if (fromUrl) {
      window.sessionStorage.setItem(UTM_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    return sanitizeUtmValue(window.sessionStorage.getItem(UTM_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function getCapturedUtmSource(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = sanitizeUtmValue(
      window.sessionStorage.getItem(UTM_STORAGE_KEY)
    );
    if (stored) return stored;
    return captureUtmSourceFromUrl();
  } catch {
    return null;
  }
}
