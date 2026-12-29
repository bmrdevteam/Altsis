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
    // 펼친 알림의 컬러 아이콘. favicon.ico(2.3MB)는 알림마다 받기엔 무겁다.
    icon: "/icon-192.png",
    // 안드로이드 상단 알림줄은 알파 모양만 흰색으로 그리므로,
    // 투명 바탕에 흰 "Alt" 글자만 있는 단색 이미지를 쓴다. 불투명 로고는 흰 사각형이 된다.
    badge: "/notification-badge.png",
    tag: data.tag || "altsis-notification",
    renotify: true,
    // 서버가 보낸 시각. 휴대폰에 늦게 닿으면 알림에 「몇 분 전」으로 보여 늦은 것을 바로 알 수 있다.
    ...(typeof data.sentAt === "number" ? { timestamp: data.sentAt } : {}),
    data: {
      url: data.url || "/",
    },
  };

  event.waitUntil(
    (async () => {
      // 알림부터 띄운다. 뱃지가 늦거나 멈춰도 알림은 늦지 않게.
      await self.registration.showNotification(title, options);
      await setBadgeFromPayload(data.badgeCount);
      // 앱을 열지 않고 알림만 받는 휴대폰도 새 sw.js를 받도록 업데이트를 확인한다.
      // 새 버전은 skipWaiting으로 바로 켜지므로 다음 알림부터 새 설정을 쓴다.
      try {
        await self.registration.update();
      } catch {
        // 오프라인 등으로 확인하지 못하면 다음 알림이나 화면 열 때 다시 확인한다.
      }
    })()
  );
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
