/**
 * 알림마다의 Alter 제안(GET·POST /ai/alter/notice-suggestions, backend services/alterNoticeSuggest.js).
 * 고르는 일은 서버가 지금 상태로 하고(AI를 쓰지 않는다), 화면은 단추의 글만 정한다.
 */
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import type { TAlterNotice } from "contexts/alterPending";
import type { TNotificationReceived } from "types/notification";
import { shownNotification } from "./notificationText";

export type TNoticeSuggestion = {
  kind: "remind" | "approve" | "addEvent" | "prep";
  /** remind: 안 낸 사람 수(done이면 보낸 사람 수) */
  count?: number;
  /** 이 알림을 받은 뒤 이미 했다 */
  done?: boolean;
  /** 있으면 Alter 대화로 시작하는 제안(addEvent·prep). 없으면 확인 카드가 열린다. */
  entity?: TAlterNotice;
};
export type TNoticeSuggestions = Record<string, TNoticeSuggestion>;

const api = () => `${process.env.REACT_APP_SERVER_URL}/api/ai/alter/notice-suggestions`;

const SUGGESTED_TYPES = new Set(["formDeadline", "altFormApprovalRequest", "newPost", "reminder", "scheduleStart"]);
/** 서버에 물어볼 만한 알림인가. 이런 알림이 하나도 없으면 묻지 않는다. */
export const mayHaveSuggestion = (notification: TNotificationReceived) =>
  SUGGESTED_TYPES.has(String(notification.notificationType || "")) && !!notification.relatedEntity;

export const loadNoticeSuggestions = async (place: string): Promise<TNoticeSuggestions> => {
  const res = await fetch(`${api()}?season=${encodeURIComponent(place)}`, { credentials: "include" });
  if (!res.ok) return {};
  const data = await res.json().catch(() => ({}));
  return data?.suggestions || {};
};

/** 확인 카드를 만들고 그 카드가 든 대화의 id를 받는다. 이미 처리됐으면 null. */
export const startNoticeSuggestion = async (id: string, place: string, label: string): Promise<string | null> => {
  const res = await fetch(`${api()}/${encodeURIComponent(id)}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ season: place, label }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.conversationId) return String(data.conversationId);
  if (res.status === 404 || res.status === 409) return null;
  throw new Error(i18n.t("common:notif.suggest.failed"));
};

/** 단추에 쓰는 글. */
export const suggestionLabel = ({ kind, count = 0, done }: TNoticeSuggestion) => {
  if (done) return i18n.t(countKey("common:notif.suggest.sent", count), { n: count });
  if (kind === "remind") return i18n.t(countKey("common:notif.suggest.remind", count), { n: count });
  return i18n.t(`common:notif.suggest.${kind}` as const);
};

/** 알림이 가리키는 것의 이름(활동·글·일정). 서버가 만든 글이면 값에서, 아니면 제목 그대로. */
const subjectOf = (notification: TNotificationReceived) => {
  const params = notification.i18n?.title?.params;
  return String(params?.title || params?.formTitle || params?.head || shownNotification(notification).title);
};

/** 대화에 내 말로 남는 글. Alter로 시작하는 제안은 이 글이 그대로 부탁이 된다. */
export const suggestionAsk = (notification: TNotificationReceived, suggestion: TNoticeSuggestion) => {
  const name = subjectOf(notification);
  if (suggestion.kind === "addEvent") return i18n.t("common:notif.suggest.askEvent", { name });
  if (suggestion.kind === "prep") return i18n.t("common:notif.suggest.askPrep", { name });
  return `${suggestionLabel(suggestion)} · ${name}`;
};
