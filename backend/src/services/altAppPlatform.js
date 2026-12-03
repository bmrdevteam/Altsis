/**
 * 실행 중인 앱의 외부 자료, 알림, 리마인더, 푸시.
 * 외부 요청에는 사용자 식별자를 넣지 않는다.
 */

import webpush from "web-push";
import { User } from "../models/User.js";
import { Reminder } from "../models/Reminder.js";
import { AltAppPushSub } from "../models/AltAppPushSub.js";
import { loadRunnerByToken } from "./altApps.js";
import { parseAppPolicy } from "./altAppCapabilities.js";
import { fetchProvider } from "./altAppProviders.js";
import { sendAutoNotification } from "./notifications.js";
import { registerStandaloneReminder } from "./schedulerQueue.js";
import { logger } from "../log/logger.js";

const buckets = new Map();

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  error.code = status === 400 ? "VALIDATION" : "FORBIDDEN";
  return error;
}

function hitLimit(key, max, windowMs) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now - bucket.start > windowMs) {
    buckets.set(key, { start: now, count: 1 });
    return false;
  }
  bucket.count += 1;
  return bucket.count > max;
}

function activeHtml(bundle) {
  if (bundle.app.publishedHtml) return bundle.app.publishedHtml;
  if (bundle.isStaff) return bundle.app.html || "";
  return "";
}

function vapidKeys() {
  const publicKey = process.env.VAPID_PUBLIC_KEY || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY || "";
  if (!publicKey || !privateKey) return null;
  return {
    publicKey,
    privateKey,
    subject: process.env.VAPID_SUBJECT || "mailto:admin@altsis.local",
  };
}

async function roster(academyId, board) {
  const ids = [];
  if (board.creator) ids.push(board.creator);
  for (const member of board.members?.users || []) {
    if (member?.user) ids.push(member.user);
  }
  if (!ids.length) return [];
  const users = await User(academyId).find({ _id: { $in: ids } }).select("userId userName");
  return users.map((user) => ({
    user: user._id,
    userId: user.userId,
    userName: user.userName,
  }));
}

function pickRecipients(target, people, self) {
  if (target == null || target === "" || target === "me") return [self];
  if (target === "board-members") return people.length ? people : [self];
  const wanted = (Array.isArray(target) ? target : String(target).split(","))
    .map((item) => String(item || "").trim())
    .filter(Boolean);
  return people.filter((person) => wanted.includes(person.userId) || wanted.includes(String(person.user)));
}

export async function proxyAppProvider(academyId, token, user, provider, params) {
  const bundle = await loadRunnerByToken(academyId, token, user);
  const policy = parseAppPolicy(activeHtml(bundle));
  const id = String(provider || "").trim().toLowerCase();
  if (!policy.providers.includes(id)) throw fail(403, "이 앱에 허용되지 않은 자료입니다.");
  if (hitLimit(`proxy:${academyId}:${token}:${id}`, 30, 60 * 1000)) {
    throw fail(429, "자료를 너무 자주 요청했습니다. 잠시 후 다시 시도해 주세요.");
  }
  const safe = {};
  if (params && typeof params === "object") {
    if (params.latitude != null) safe.latitude = params.latitude;
    if (params.longitude != null) safe.longitude = params.longitude;
    if (params.year != null) safe.year = params.year;
  }
  return fetchProvider(id, safe);
}

export async function notifyFromApp(academyId, token, user, input = {}) {
  const bundle = await loadRunnerByToken(academyId, token, user);
  const message = String(input.message || "").trim().slice(0, 300);
  if (!message) throw fail(400, "알림 내용을 적어 주세요.");
  const target = input.target;
  if (target === "board-members" && !bundle.isStaff) {
    throw fail(403, "모두에게 보내는 알림은 선생님만 할 수 있습니다.");
  }
  const limit = target === "board-members" ? 2 : 8;
  if (hitLimit(`notify:${academyId}:${bundle.form._id}:${user.userId}:${target === "board-members" ? "all" : "one"}`, limit, 60 * 1000)) {
    throw fail(429, "알림을 너무 자주 보냈습니다. 잠시 후 다시 시도해 주세요.");
  }
  const people = await roster(academyId, bundle.board);
  const self = { user: user._id, userId: user.userId, userName: user.userName };
  const recipients = pickRecipients(target, people, self);
  if (!recipients.length) throw fail(403, "그 사람에게는 보낼 수 없습니다.");
  const created = await sendAutoNotification({
    academyId,
    toUserList: recipients,
    notificationType: "altApp",
    category: "앱",
    title: String(bundle.form.title || "앱").slice(0, 80),
    description: message,
    relatedEntity: { type: "altForm", id: bundle.form._id },
    fromUser: { _id: user._id, userId: user.userId, userName: user.userName },
  });
  const pushed = await sendAppPushes(academyId, bundle.app._id, recipients, {
    title: String(bundle.form.title || "앱").slice(0, 80),
    body: message,
  });
  return { sent: created?.length || recipients.length, push: pushed.sent };
}

export async function remindFromApp(academyId, token, user, input = {}) {
  const bundle = await loadRunnerByToken(academyId, token, user);
  const title = String(input.title || "").trim().slice(0, 80);
  if (!title) throw fail(400, "알림 제목을 적어 주세요.");
  const when = new Date(input.at || input.time || "");
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() - 60 * 1000) {
    throw fail(400, "알림 시각이 올바르지 않습니다.");
  }
  if (hitLimit(`remind:${academyId}:${bundle.form._id}:${user.userId}`, 10, 60 * 60 * 1000)) {
    throw fail(429, "예약을 너무 많이 했습니다.");
  }
  const pending = await Reminder(academyId).countDocuments({
    user: user._id,
    altAppForm: bundle.form._id,
    completed: { $ne: true },
    notified: { $ne: true },
  });
  if (pending >= 10) throw fail(429, "예약이 너무 많습니다.");
  const repeat = input.repeat === "daily" ? "daily" : "once";
  const reminder = await Reminder(academyId).create({
    user: user._id,
    userId: user.userId,
    userName: user.userName,
    title,
    memo: `${bundle.form.title || "앱"}에서 예약`,
    reminderTime: when,
    repeat,
    altAppForm: bundle.form._id,
  });
  await registerStandaloneReminder(academyId, reminder);
  return { id: String(reminder._id), at: reminder.reminderTime, repeat };
}

export function appPushStatus() {
  const keys = vapidKeys();
  if (!keys) return { enabled: false, publicKey: "", message: "이 서버는 아직 푸시 알림을 보내지 않아요." };
  return { enabled: true, publicKey: keys.publicKey, message: "" };
}

export async function saveAppPush(academyId, token, user, subscription) {
  const status = appPushStatus();
  if (!status.enabled) throw fail(400, status.message);
  const bundle = await loadRunnerByToken(academyId, token, user);
  const endpoint = String(subscription?.endpoint || "");
  const p256dh = String(subscription?.keys?.p256dh || "");
  const auth = String(subscription?.keys?.auth || "");
  if (!endpoint.startsWith("https://") || !p256dh || !auth) {
    throw fail(400, "구독 정보가 올바르지 않습니다.");
  }
  await AltAppPushSub(academyId).findOneAndUpdate(
    { endpoint, app: bundle.app._id },
    {
      $set: {
        user: user._id,
        userId: user.userId,
        keys: { p256dh, auth },
        expirationTime: subscription.expirationTime ? new Date(subscription.expirationTime) : null,
      },
    },
    { upsert: true }
  );
  return { ok: true };
}

async function sendAppPushes(academyId, appId, recipients, payload) {
  const keys = vapidKeys();
  if (!keys || !recipients.length) return { sent: 0 };
  webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
  const userIds = recipients.map((person) => person.user);
  const subs = await AltAppPushSub(academyId).find({ app: appId, user: { $in: userIds } });
  let sent = 0;
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.keys?.p256dh, auth: sub.keys?.auth } },
        JSON.stringify({ title: payload.title, body: payload.body })
      );
      sent += 1;
    } catch (error) {
      logger.warn(`app push failed: ${error.message}`);
      if (error.statusCode === 404 || error.statusCode === 410) {
        await AltAppPushSub(academyId).deleteOne({ _id: sub._id });
      }
    }
  }
  return { sent };
}
