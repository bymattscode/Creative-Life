"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import {
  COOKIE_CONSENT_STORAGE_KEY,
  useCookieConsent,
} from "@/context/CookieConsentContext";

function isAnalyticsStillConsented(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { analytics?: unknown };
    return parsed?.analytics === true;
  } catch {
    return false;
  }
}

function handleBeforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  return isAnalyticsStillConsented() ? event : null;
}

export function ConsentAnalytics() {
  const { hasAnalyticsConsent } = useCookieConsent();

  if (!hasAnalyticsConsent) {
    return null;
  }

  return <Analytics beforeSend={handleBeforeSend} />;
}
