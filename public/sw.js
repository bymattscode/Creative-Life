const CACHE_NAME = "creative-life-static-v3";

const STATIC_ASSET_EXACT = new Set([
  "/logo-icon.png",
  "/icon.png",
  "/manifest.webmanifest",
]);

function isCacheableStaticPath(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    STATIC_ASSET_EXACT.has(pathname)
  );
}

function sanitizeNotificationUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "/";
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin !== self.location.origin) {
      return "/";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith("creative-life-") && key !== CACHE_NAME
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Strict never-intercept bypass for mutations
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strict bypass: cross-origin, Supabase, API, Auth, and OAuth PKCE callbacks
  if (
    url.origin !== self.location.origin ||
    url.hostname.includes("supabase.co") ||
    url.href.includes("supabase.co") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth") ||
    url.searchParams.has("code") ||
    url.searchParams.has("access_token") ||
    url.searchParams.has("refresh_token") ||
    url.searchParams.has("error")
  ) {
    return;
  }

  // HTML navigations: strictly network-first so fresh deploys load immediately
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put("/", copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match("/");
          if (cached) return cached;
          return new Response("Sem conexão no momento.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        })
    );
    return;
  }

  // Static versioned assets and app icons: cache-first with network fill
  if (isCacheableStaticPath(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return response;
        });
      })
    );
  }
});

self.addEventListener("push", (event) => {
  let title = "Creative Life";
  let body = "Você tem um novo lembrete no Creative Life.";
  let targetUrl = "/";
  let tag = "creative-life-reminder";
  let icon = "/icons/icon-192.png";
  let badge = "/logo-icon.png";

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.title === "string" && parsed.title.trim()) {
          title = parsed.title.trim().slice(0, 120);
        }
        if (typeof parsed.body === "string" && parsed.body.trim()) {
          body = parsed.body.trim().slice(0, 320);
        }
        targetUrl = sanitizeNotificationUrl(parsed.url);
        if (typeof parsed.tag === "string" && parsed.tag.trim()) {
          tag = parsed.tag.trim().slice(0, 120);
        }
        if (typeof parsed.icon === "string" && parsed.icon.trim()) {
          const safeIcon = sanitizeNotificationUrl(parsed.icon);
          if (safeIcon !== "/") {
            icon = safeIcon;
          }
        }
        if (typeof parsed.badge === "string" && parsed.badge.trim()) {
          const safeBadge = sanitizeNotificationUrl(parsed.badge);
          if (safeBadge !== "/") {
            badge = safeBadge;
          }
        }
      }
    } catch {
      try {
        const plain = event.data.text();
        if (plain && plain.trim()) {
          body = plain.trim().slice(0, 320);
        }
      } catch {
        // Keep default fallback copy
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag,
      data: { url: targetUrl },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetPath = sanitizeNotificationUrl(event.notification.data?.url);
  const fullTargetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          try {
            const clientUrl = new URL(client.url);
            if (clientUrl.origin === self.location.origin) {
              if (
                clientUrl.href !== fullTargetUrl &&
                typeof client.navigate === "function"
              ) {
                await client.navigate(fullTargetUrl).catch(() => {});
              }
              if (typeof client.focus === "function") {
                return client.focus();
              }
              return client;
            }
          } catch {
            // Skip malformed client URL
          }
        }
        if (typeof self.clients.openWindow === "function") {
          return self.clients.openWindow(fullTargetUrl);
        }
        return undefined;
      })
  );
});
