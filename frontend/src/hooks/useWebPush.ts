import { useCallback } from "react";
import useAPIv2 from "hooks/useAPIv2";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** 이 기기의 푸시 등록. 등록한 적이 없으면 null (ready는 등록이 없으면 끝나지 않아 쓰지 않는다) */
const currentSubscription = async (): Promise<PushSubscription | null> => {
  if (!isWebPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
};

export function useWebPush() {
  const { NotificationAPI } = useAPIv2();

  const ensureServiceWorker = useCallback(async () => {
    if (!("serviceWorker" in navigator)) {
      throw new Error("SERVICE_WORKER_UNSUPPORTED");
    }
    const registration = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    return registration;
  }, []);

  const enableWebPush = useCallback(async () => {
    if (!isWebPushSupported()) {
      throw new Error("WEB_PUSH_UNSUPPORTED");
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      throw new Error("PERMISSION_DENIED");
    }

    const { publicKey } = await NotificationAPI.RVapidPublicKey();
    const registration = await ensureServiceWorker();

    // VAPID 키가 바뀌었거나 이전 구독이 깨진 경우를 위해 항상 재구독
    const existing = await registration.pushManager.getSubscription();
    if (existing) {
      await NotificationAPI.DPushSubscription({
        query: { endpoint: existing.endpoint },
      }).catch(() => {
        // best-effort: server row may already be gone
      });
      await existing.unsubscribe().catch(() => {
        // best-effort: local subscription may already be gone
      });
    }

    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    });

    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      throw new Error("INVALID_SUBSCRIPTION");
    }

    await NotificationAPI.CPushSubscription({
      data: {
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
        expirationTime: json.expirationTime ?? null,
      },
    });

    await NotificationAPI.UNotificationSettings({
      data: { webPushEnabled: true },
    });

    return true;
  }, [NotificationAPI, ensureServiceWorker]);

  /** 이 기기에서만 끈다. 다른 기기의 등록은 그대로 두고, 남은 기기가 없으면 서버가 계정의 스위치도 끈다. */
  const disableWebPush = useCallback(async () => {
    const subscription = await currentSubscription();
    if (!subscription) return;
    await NotificationAPI.DPushSubscription({ query: { endpoint: subscription.endpoint } });
    await subscription.unsubscribe().catch(() => {
      // best-effort: 서버의 등록은 이미 지웠다
    });
  }, [NotificationAPI]);

  /** 이 기기가 지금 로그인한 사람의 잠금화면 알림을 받는 중인지 */
  const readDeviceOn = useCallback(async () => {
    const subscription = await currentSubscription();
    if (!subscription) return false;
    const { on } = await NotificationAPI.RPushDevice({ query: { endpoint: subscription.endpoint } });
    return on;
  }, [NotificationAPI]);

  const sendTestPush = useCallback(async () => {
    return NotificationAPI.CTestPush();
  }, [NotificationAPI]);

  return {
    isWebPushSupported: isWebPushSupported(),
    enableWebPush,
    disableWebPush,
    readDeviceOn,
    ensureServiceWorker,
    sendTestPush,
  };
}
