"use client";

import React, { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import posthog from "posthog-js";
import { useCookieConsent } from "@/context/CookieConsentContext";
import { setPostHogReady, usePostHogReady } from "@/lib/analytics/events";
import { captureUtmSourceFromUrl } from "@/lib/analytics/utm";

const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function sanitizePostHogHost(raw: string | undefined): string {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return DEFAULT_POSTHOG_HOST;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:") return DEFAULT_POSTHOG_HOST;
    return parsed.origin;
  } catch {
    return DEFAULT_POSTHOG_HOST;
  }
}

function getPostHogConfig(): { apiKey: string; apiHost: string } | null {
  const apiKey = cleanEnvValue(process.env.NEXT_PUBLIC_POSTHOG_KEY);
  if (!apiKey) return null;
  const apiHost = sanitizePostHogHost(process.env.NEXT_PUBLIC_POSTHOG_HOST);
  return { apiKey, apiHost };
}

function PostHogPageView({ enabled }: { enabled: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedUrlRef = useRef<string | null>(null);

  useEffect(() => {
    captureUtmSourceFromUrl();
    if (!enabled) {
      lastTrackedUrlRef.current = null;
      return;
    }
    if (!pathname) return;

    const query = searchParams?.toString();
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${pathname}${query ? `?${query}` : ""}`
        : `${pathname}${query ? `?${query}` : ""}`;

    if (lastTrackedUrlRef.current === url) return;
    lastTrackedUrlRef.current = url;

    try {
      posthog.capture("$pageview", { $current_url: url });
    } catch {
      // Ignore analytics capture errors
    }
  }, [enabled, pathname, searchParams]);

  return null;
}

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const { hasAnalyticsConsent } = useCookieConsent();
  const isPostHogReady = usePostHogReady();
  const initializedRef = useRef(false);
  const config = getPostHogConfig();
  const apiKey = config?.apiKey ?? "";
  const apiHost = config?.apiHost ?? DEFAULT_POSTHOG_HOST;

  useEffect(() => {
    captureUtmSourceFromUrl();

    if (!apiKey) {
      setPostHogReady(false);
      return;
    }

    if (hasAnalyticsConsent) {
      try {
        if (!initializedRef.current) {
          posthog.init(apiKey, {
            api_host: apiHost,
            capture_pageview: false,
            capture_pageleave: true,
            autocapture: true,
            session_recording: {
              maskAllInputs: true,
            },
            person_profiles: "identified_only",
            persistence: "localStorage+cookie",
          });
          initializedRef.current = true;
        } else {
          posthog.opt_in_capturing();
          posthog.startSessionRecording();
        }
        setPostHogReady(true);
      } catch {
        setPostHogReady(false);
      }
      return;
    }

    if (initializedRef.current) {
      try {
        posthog.stopSessionRecording();
        posthog.reset();
        posthog.opt_out_capturing();
      } catch {
        // Ignore opt-out cleanup errors
      }
    }
    setPostHogReady(false);
  }, [apiKey, apiHost, hasAnalyticsConsent]);

  if (!apiKey) {
    return <>{children}</>;
  }

  return (
    <>
      <Suspense fallback={null}>
        <PostHogPageView enabled={isPostHogReady} />
      </Suspense>
      {children}
    </>
  );
}
