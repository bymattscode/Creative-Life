"use client";

import type { SerializedPushSubscription } from "./types";

export const PUSH_PROMPT_DISMISSED_KEY = "cl_push_prompt_dismissed_at";
const PUSH_PROMPT_DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

export function isPushPromptDismissedRecently(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(PUSH_PROMPT_DISMISSED_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return false;
    return Date.now() - timestamp < PUSH_PROMPT_DISMISS_MS;
  } catch {
    return false;
  }
}

export function markPushPromptDismissed(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PUSH_PROMPT_DISMISSED_KEY,
      String(Date.now())
    );
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearPushPromptDismissed(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PUSH_PROMPT_DISMISSED_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

export function urlBase64ToUint8Array(
  base64String: string
): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function getBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof tz === "string" && tz.trim().length > 0) {
      return tz.trim();
    }
  } catch {
    // Fallback below
  }
  return "America/Sao_Paulo";
}

function serializeSubscription(
  sub: PushSubscription
): SerializedPushSubscription {
  const json = sub.toJSON();
  const endpoint = typeof json.endpoint === "string" ? json.endpoint : sub.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;

  if (!endpoint || !p256dh || !auth) {
    throw new Error("Não foi possível ler as chaves da assinatura de notificação.");
  }

  return {
    endpoint,
    keys: {
      p256dh,
      auth,
    },
  };
}

export async function getCurrentBrowserPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const existingReg = await navigator.serviceWorker.getRegistration("/");
    const reg = existingReg ?? (await navigator.serviceWorker.ready);
    if (!reg?.pushManager) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeBrowserPush(
  vapidPublicKey: string
): Promise<SerializedPushSubscription> {
  if (!isWebPushSupported()) {
    throw new Error("Este navegador não oferece suporte a notificações push.");
  }

  const trimmedKey = vapidPublicKey.trim();
  if (!trimmedKey) {
    throw new Error("Chave pública de notificações não configurada.");
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    throw new Error(
      "Permissão de notificações bloqueada ou negada no navegador."
    );
  }

  let registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) {
    registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
    });
  }
  const readyRegistration = await navigator.serviceWorker.ready;
  const targetRegistration = readyRegistration ?? registration;

  const existing = await targetRegistration.pushManager.getSubscription();
  if (existing) {
    return serializeSubscription(existing);
  }

  const applicationServerKey = urlBase64ToUint8Array(trimmedKey);
  const created = await targetRegistration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  });

  return serializeSubscription(created);
}

export async function unsubscribeBrowserPush(): Promise<string | null> {
  const existing = await getCurrentBrowserPushSubscription();
  if (!existing) return null;
  const endpoint = existing.endpoint;
  try {
    await existing.unsubscribe();
  } catch {
    // Still return endpoint so server cleanup can proceed
  }
  return endpoint;
}
