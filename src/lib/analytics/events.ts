"use client";

import { useSyncExternalStore } from "react";
import posthog from "posthog-js";
import { COOKIE_CONSENT_STORAGE_KEY } from "@/context/CookieConsentContext";

export interface AnalyticsEventMap {
  landing_viewed: { utm_source?: string };
  auth_modal_opened: { mode: "login" | "signup"; source?: string };
  signup_started: { method: "email" | "google" };
  signup_completed: { method: "email" | "google" };
  whatsapp_saved: { source: "signup" | "first_access_modal" | "settings" };
  onboarding_first_task_created: { source?: string };
  goal_created: { area?: string; horizon?: string };
  habit_completed: { habit_kind?: "boolean" | "quantitative" };
  push_prompt_shown: { auto_prompt: boolean };
  push_enabled: { auto_prompt?: boolean };
  push_dismissed: { reason?: "later_button" | "closed" };
  google_calendar_connected: { source?: "oauth_callback" };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;

let posthogReady = false;
const readyListeners = new Set<() => void>();

function notifyPostHogReadyListeners(): void {
  for (const listener of readyListeners) {
    listener();
  }
}

export function subscribePostHogReady(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

export function getPostHogReadySnapshot(): boolean {
  return posthogReady;
}

function getPostHogReadyServerSnapshot(): boolean {
  return false;
}

export function usePostHogReady(): boolean {
  return useSyncExternalStore(
    subscribePostHogReady,
    getPostHogReadySnapshot,
    getPostHogReadyServerSnapshot
  );
}

function hasPostHogKey(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim());
}

function hasStoredAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return false;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return false;
    }
    return (parsed as Record<string, unknown>).analytics === true;
  } catch {
    return false;
  }
}

function canCapture(): boolean {
  return (
    typeof window !== "undefined" &&
    posthogReady &&
    hasPostHogKey() &&
    hasStoredAnalyticsConsent()
  );
}

export function setPostHogReady(ready: boolean): void {
  if (posthogReady === ready) return;
  posthogReady = ready;
  notifyPostHogReadyListeners();
}

export function trackEvent<K extends AnalyticsEventName>(
  event: K,
  properties?: AnalyticsEventMap[K]
): void {
  if (!canCapture()) return;
  try {
    posthog.capture(
      event,
      properties as Record<string, unknown> | undefined
    );
  } catch {
    // Analytics must never interrupt user flows
  }
}

export function identifyAnalyticsUser(
  userId: string,
  props: { email?: string; whatsapp?: string } = {}
): void {
  if (!canCapture() || !userId) return;
  try {
    const personProps: Record<string, string> = {};
    if (props.email) personProps.email = props.email;
    if (props.whatsapp) personProps.whatsapp = props.whatsapp;
    posthog.identify(userId, personProps);
  } catch {
    // Analytics must never interrupt user flows
  }
}

export function resetAnalyticsUser(): void {
  if (typeof window === "undefined" || !posthogReady || !hasPostHogKey()) return;
  try {
    posthog.reset();
  } catch {
    // Ignore reset errors cleanly
  }
}
