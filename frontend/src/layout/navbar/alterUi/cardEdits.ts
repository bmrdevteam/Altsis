/**
 * 확인 카드에서 사람이 고치는 칸: 받는 사람 빼기와 보낼 글(backend alter/core/cardEdits.js).
 * 고친 값을 카드 id마다 기억했다가 확인을 누를 때 요청에 실어 보낸다(confirmationApi redeemConfirmation). 서버가 카드 기록과 맞춰 본다.
 */
import i18n from "i18n";

export type TCardPerson = { key: string; label: string };
export type TCardEdits = {
  people?: TCardPerson[];
  message?: { value: string; max: number; notice?: { key: string; params?: Record<string, string | number> } };
};
type TEdited = { people?: string[]; message?: string };

const edited = new Map<string, TEdited>();

export const cardEditsOf = (cardId: string) => edited.get(cardId);
export const editCard = (cardId: string, next: TEdited) => {
  edited.set(cardId, { ...edited.get(cardId), ...next });
};

/** 서버가 준 칸 가운데 그릴 수 있는 것만. 없으면 null. */
export const usableEdits = (value: unknown): TCardEdits | null => {
  const one = value as TCardEdits | null | undefined;
  if (!one || typeof one !== "object") return null;
  const people = Array.isArray(one.people) ? one.people.filter((p) => p && typeof p.key === "string" && typeof p.label === "string") : [];
  const message = typeof one.message?.value === "string" ? one.message : undefined;
  return people.length || message ? { ...(people.length ? { people } : {}), ...(message ? { message } : {}) } : null;
};

/** 고치기 전 글. 서버가 만든 기본 글이면 화면 언어로 그린다. */
export const basicMessage = (message: NonNullable<TCardEdits["message"]>) =>
  message.notice && i18n.exists(`notice:${message.notice.key}`)
    ? String(i18n.t(`notice:${message.notice.key}` as never, message.notice.params as never))
    : message.value;
