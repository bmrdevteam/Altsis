/**
 * 알림을 화면 언어로 그릴 글.
 *
 * 저장된 글(category·title·description)은 늘 한국어다. 한국어 화면은 그 글을 그대로 쓰고(사전을 거치지 않는다),
 * 다른 언어 화면만 서버가 덧붙인 `i18n`(칸마다 `{ key, params }`, backend/src/notices/catalog.js)으로 다시 그린다.
 * 키가 그 언어 사전에 없거나 값이 모자라면(옛 알림·사용자가 쓴 글·아직 없는 키) 저장된 글 그대로다.
 *
 * 그리는 데만 쓴다. 이동 경로·읽음 처리·Alter에 가는 글은 저장된 값을 쓴다.
 */
import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import type { TNoticeI18n, TNoticeText } from "types/notification";

const NOTICE_NS = "notice";
/** 보낸 사람이 없는 알림에 서버가 넣는 값 (backend/src/services/notifications.js) */
const SYSTEM_USER_ID = "system";
const SYSTEM_USER_NAME = "시스템";
const PLACEHOLDER = /\{\{\s*([^{}\s]+)\s*\}\}/g;

type TValues = Record<string, string | number>;

export type TNotificationTextSource = {
  category?: string;
  title?: string;
  description?: string;
  fromUserId?: string;
  fromUserName?: string;
  i18n?: TNoticeI18n | null;
};

export type TShownNotification = {
  category?: string;
  title: string;
  description?: string;
  fromUserName?: string;
};

const isKoreanScreen = () => i18n.language === DEFAULT_LOCALE;

/** 사전에 끼울 값: 글·수만 남긴다. */
const valuesOf = (params: unknown): TValues => {
  const out: TValues = {};
  if (!params || typeof params !== "object") return out;
  for (const [name, value] of Object.entries(params)) {
    if (typeof value === "string" || typeof value === "number") out[name] = value;
  }
  return out;
};

/** 지금 화면 언어의 notice 사전으로 그린 글. 그릴 수 없으면 undefined. */
const fromDictionary = (text?: TNoticeText | null): string | undefined => {
  const key = text?.key;
  // 서버가 준 키로 다른 영역의 글을 꺼내지 못하게 영역 구분자(:)가 든 키는 받지 않는다.
  if (typeof key !== "string" || !key || key.includes(":")) return undefined;
  const template: unknown = i18n.getResource(i18n.language, NOTICE_NS, key);
  if (typeof template !== "string") return undefined;
  const values = valuesOf(text?.params);
  const names = Array.from(template.matchAll(PLACEHOLDER), (m) => m[1]);
  if (names.some((name) => !(name in values))) return undefined;
  return String(i18n.t(`${NOTICE_NS}:${key}` as never, { replace: values } as never));
};

const shownField = (stored: string | undefined, text?: TNoticeText | null) =>
  fromDictionary(text) ?? stored;

/** 알림 한 건의 화면 글. 한국어 화면에서는 저장된 글과 글자까지 같다. */
export const shownNotification = (n: TNotificationTextSource): TShownNotification => {
  const stored = {
    category: n.category,
    title: n.title ?? "",
    description: n.description,
    fromUserName: n.fromUserName,
  };
  if (isKoreanScreen()) return stored;
  const isSystem = n.fromUserId === SYSTEM_USER_ID && n.fromUserName === SYSTEM_USER_NAME;
  return {
    category: shownField(stored.category, n.i18n?.category),
    title: shownField(stored.title, n.i18n?.title) ?? "",
    description: shownField(stored.description, n.i18n?.description),
    fromUserName: isSystem ? i18n.t("common:notif.system") : stored.fromUserName,
  };
};
