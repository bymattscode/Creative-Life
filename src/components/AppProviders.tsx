"use client";

import React, { Suspense } from "react";
import { MotionConfig } from "framer-motion";
import { ThemeProvider } from "@/context/ThemeContext";
import { CookieConsentProvider } from "@/context/CookieConsentContext";
import { PostHogProvider } from "@/components/analytics/PostHogProvider";
import { AuthProvider } from "@/context/AuthContext";
import { CookieConsentBanner } from "@/components/legal/CookieConsentBanner";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <CookieConsentProvider>
          <PostHogProvider>
            <AuthProvider>
              {children}
              <Suspense fallback={null}>
                <CookieConsentBanner />
              </Suspense>
            </AuthProvider>
          </PostHogProvider>
        </CookieConsentProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
