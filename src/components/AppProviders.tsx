"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { ThemeProvider } from "@/context/ThemeContext";
import { CookieConsentProvider } from "@/context/CookieConsentContext";
import { PostHogProvider } from "@/components/analytics/PostHogProvider";
import { CookieConsentBanner } from "@/components/legal/CookieConsentBanner";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <CookieConsentProvider>
          <PostHogProvider>
            {children}
            <CookieConsentBanner />
          </PostHogProvider>
        </CookieConsentProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
