/**
 * Web Push 발송 도우미: 구독별 발송, 홈 화면 뱃지 수, 수신자 동시 처리.
 * @namespace Services.WebPushSend
 */
import webpush from "web-push";
import {
  ChatMessage,
  ChatRoom,
  Notification,
  PushSubscription,
} from "../models/index.js";
import { logger } from "../log/logger.js";
import { listInactiveUserIds } from "./userActivation.js";

/**
 * 알림 서버(FCM 등)에 바로 보내 달라고 요청한다.
 * 기본(normal)이면 Android 절전 모드에서 몇 분씩 늦게 뜬다.
 */
export const PUSH_OPTIONS = { urgency: "high", TTL: 60 * 60 * 24 };

/** 한 번에 같이 처리하는 수신자 수 (큰 보드에서 마지막 사람이 늦게 받지 않게) */
export const PUSH_CONCURRENCY = 8;

/**
 * items를 limit개씩 동시에 처리한다. 한 항목이 실패해도 나머지는 계속한다.
 */
export const runWithConcurrency = async (items, limit, worker) => {
  const list = Array.from(items || []);
  let next = 0;
  const lanes = Array.from(
    { length: Math.min(Math.max(1, limit), list.length) },
    async () => {
      while (next < list.length) {
        const index = next;
        next += 1;
        await worker(list[index], index);
      }
    }
  );
  await Promise.all(lanes);
};

/** 사용자별 구독을 한 번에 불러 userKey → 구독 목록으로 묶는다. 비활성 계정은 알림 메일처럼 뺀다. */
export const loadSubscriptionsByUser = async (academyId, userObjectIds) => {
  const byUser = new Map();
  if (!userObjectIds?.length) return byUser;
  const subs = await PushSubscription(academyId).find({
    user: { $in: userObjectIds },
  });
  const inactive = await listInactiveUserIds(academyId, subs.map((sub) => sub.user));
  for (const sub of subs) {
    const key = String(sub.user);
    if (inactive.has(key)) continue;
    if (!byUser.has(key)) byUser.set(key, []);
    byUser.get(key).push(sub);
  }
  return byUser;
};

/** 방마다 이 사용자가 안 읽은 메시지를 세는 조건 (보관한 방은 뺀다) */
export const unreadChatFilters = (rooms, userId) => {
  const filters = [];
  for (const room of rooms || []) {
    const participant = room.participants?.find(
      (p) => String(p.user) === userId
    );
    if (participant?.isArchived) continue;
    const filter = { room: room._id };
    if (participant?.lastReadAt) {
      filter.createdAt = { $gt: participant.lastReadAt };
    }
    filters.push(filter);
  }
  return filters;
};

/**
 * 홈 화면 뱃지용: 미확인 알림 + 채팅 미읽음 합
 */
export const getAppBadgeCount = async (academyId, userObjectId) => {
  const userId = String(userObjectId);
  const [notificationCount, rooms] = await Promise.all([
    Notification(academyId).countDocuments({
      user: userObjectId,
      type: "received",
      checked: false,
      notificationType: { $ne: "direct" },
    }),
    ChatRoom(academyId)
      .find({
        "participants.user": userObjectId,
        isActive: true,
        // 보드 방은 개수가 많아 뱃지 집계·푸시 지연을 유발할 수 있어 제외
        type: { $ne: "board" },
      })
      .select("participants")
      .lean(),
  ]);

  const filters = unreadChatFilters(rooms, userId);
  if (filters.length === 0) return notificationCount;
  // 방마다 한 번씩 세던 것을 한 번에 센다
  const chatUnread = await ChatMessage(academyId).countDocuments({
    sender: { $ne: userObjectId },
    isDeleted: false,
    $or: filters,
  });
  return notificationCount + chatUnread;
};

export const sendToSubscriptions = async (academyId, subs, payload, userId) => {
  let sent = 0;
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth,
            },
          },
          payload,
          PUSH_OPTIONS
        );
        sent += 1;
      } catch (err) {
        const status = err?.statusCode;
        if (status === 404 || status === 410) {
          await PushSubscription(academyId).deleteOne({ _id: sub._id });
          logger.info(`Removed stale push subscription ${sub._id}`);
        } else {
          logger.warn(
            `Web Push failed for ${userId}: ${err?.message || err}`
          );
        }
      }
    })
  );
  return sent;
};
