/**
 * 확인 카드에서 고르는 칸(예: 보드 글·활동의 공개 범위, backend alter/core/cardChoice.js).
 * 고른 보기 이름을 카드 id마다 기억했다가, 확인을 누를 때 요청에 실어 보낸다(confirmationApi redeemConfirmation).
 * 서버는 카드 기록의 보기와 맞춰 보고 넣을 값을 정한다. 화면은 보기 이름만 안다.
 */
export type AlterCardChoice = {
  field: string;
  label: string;
  value: string;
  options: { key: string; label: string }[];
};

const picked = new Map<string, string>();

/** 카드에서 고른 보기. 고르지 않았으면 undefined(서버가 기본 보기를 쓴다). */
export const cardChoiceOf = (cardId: string) => picked.get(cardId);

export const pickCardChoice = (cardId: string, key: string) => {
  picked.set(cardId, key);
};

/** 서버가 준 칸 가운데 그릴 수 있는 것만. 모양이 어긋나면 null. */
export const usableChoice = (choice: unknown): AlterCardChoice | null => {
  const one = choice as AlterCardChoice | null | undefined;
  if (!one || typeof one.field !== "string" || !Array.isArray(one.options)) return null;
  const options = one.options.filter((opt) => opt && typeof opt.key === "string" && typeof opt.label === "string");
  return options.length > 1 ? { ...one, options } : null;
};
