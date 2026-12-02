/* Altsis Web Push Service Worker */

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

async function setBadgeFromPayload(badgeCount) {
  if (typeof badgeCount !== "number" || Number.isNaN(badgeCount)) return;
  try {
    if (badgeCount > 0 && self.registration.setAppBadge) {
      await self.registration.setAppBadge(badgeCount);
    } else if (badgeCount <= 0 && self.registration.clearAppBadge) {
      await self.registration.clearAppBadge();
    }
  } catch {
    // Badging API 미지원 환경은 무시
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {
      title: "Altsis",
      body: event.data ? event.data.text() : "",
    };
  }

  const title = data.title || "Altsis";
  const body =
    (data.body && String(data.body).trim()) ||
    "알림을 확인하려면 탭하세요.";
  const options = {
    body,
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    tag: data.tag || "altsis-notification",
    renotify: true,
    data: {
      url: data.url || "/",
    },
  };

  event.waitUntil(
    (async () => {
      await setBadgeFromPayload(data.badgeCount);
      await self.registration.showNotification(title, options);
    })()
  );
});

const APP_SHELL = "altsis-app-shell-v1";

function isAppNavigation(url, request) {
  return request.mode === "navigate" && /^\/[^/]+\/apps\/[^/]+\/?$/.test(url.pathname);
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const appNav = isAppNavigation(url, event.request);
  const lib = url.pathname.indexOf("/altsis-libs/") === 0;
  if (!appNav && !lib) return;
  event.respondWith((async () => {
    const cache = await caches.open(APP_SHELL);
    try {
      const fresh = await fetch(event.request);
      if (fresh && fresh.ok) cache.put(event.request, fresh.clone());
      return fresh;
    } catch (error) {
      const cached = await cache.match(event.request);
      if (cached) return cached;
      if (appNav) {
        return new Response(
          "<!doctype html><meta charset=\"utf-8\"><title>오프라인</title><p>연결되면 앱을 다시 열 수 있어요.</p>",
          { headers: { "Content-Type": "text/html; charset=utf-8" } }
        );
      }
      throw error;
    }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = event.notification.data?.url || "/";
  let absoluteUrl;
  try {
    absoluteUrl = new URL(rawUrl, self.location.origin).href;
  } catch {
    absoluteUrl = self.location.origin + "/";
  }

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of allClients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          await client.focus();
          client.postMessage({
            type: "NOTIFICATION_CLICK",
            url: absoluteUrl,
          });
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(absoluteUrl);
      }
    })()
  );
});
