/**
 * 에이전트에게 넘기는 대화 기록의 창.
 *
 * #718: 한 대화에 요청이 7개 쌓인 뒤 "지금까지 요청한 것을 정리해 줘"라고 하자, 앞쪽 문서 저장 2건과
 * 카드 취소 2건을 빠뜨리고 "저장된 것은 확인되지 않습니다"라고 단정했다. 기록이 마지막 8개 말(4턴)만
 * 넘어갔고, 카드를 눌렀는지 취소했는지는 기록에 없었다. 그래서
 * - 더 많은 말을 넘기되 오래된 말은 짧게 줄이고,
 * - 빠진 말이 있으면 몇 개가 빠졌는지 기록 맨 앞에 적고,
 * - 확인 카드가 있던 답에는 카드를 어떻게 했는지 적는다.
 */

import { confirmationCardState } from "./confirmationCard";

/** 서버가 받는 기록 말 수(AGENT_HISTORY_MESSAGES)와 같게 둔다. 빠진 말 안내 한 줄을 포함한다. */
export const AGENT_HISTORY_WINDOW = 20;
/** 이만큼 최근 말은 그대로, 더 오래된 말은 OLDER_CHARS로 줄인다. */
export const RECENT_FULL = 8;
export const OLDER_CHARS = 400;

type Card = Parameters<typeof confirmationCardState>[0];

/** 확인 카드가 있던 답 뒤에 붙일 한 줄. 카드가 없으면 "". */
export const cardOutcomeLine = (card: Card, now = Date.now()): string => {
  const state = confirmationCardState(card, now);
  if (state === "consumed") return "[확인 카드: 사용자가 눌러 반영함]";
  if (state === "running" || state === "unknown") return "[확인 카드: 사용자가 눌렀고 결과는 아직 모름]";
  if (state === "cancelled" && card?.replaced) return "[확인 카드: 고친 새 카드로 바뀜, 반영되지 않음]";
  if (state === "cancelled") return "[확인 카드: 사용자가 취소함, 반영되지 않음]";
  if (state === "expired") return "[확인 카드: 누르지 않고 기한이 지남, 반영되지 않음]";
  if (state === "pending" || state === "apply") return "[확인 카드: 아직 누르지 않음, 반영되지 않음]";
  return "";
};

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1))}…`);

/**
 * 최근 말은 그대로, 오래된 말은 줄여 창에 맞춘다. 창 밖으로 빠진 말이 있으면 맨 앞에 그 사실을 적는다.
 * 초안이 든 말(whole)은 길이를 이미 맞췄으므로(draftHistory.ts fitDrafts) 줄이지 않는다.
 * 줄인 말은 앞부분(문서 제목 줄과 카드 결과 줄 포함)을 남긴다.
 */
export const agentHistoryWindow = <T extends { role: string; content: string; whole?: boolean }>(
  rows: T[],
  { window = AGENT_HISTORY_WINDOW, recent = RECENT_FULL, olderChars = OLDER_CHARS } = {}
): Array<{ role: string; content: string }> => {
  const room = rows.length > window ? window - 1 : window;
  const kept = rows.slice(-room);
  const dropped = rows.length - kept.length;
  const out = kept.map((row, i) => ({
    role: row.role,
    content: i < kept.length - recent && !row.whole ? clip(row.content, olderChars) : row.content,
  }));
  if (!dropped) return out;
  return [
    {
      role: "user",
      content: `[이 대화의 앞쪽 말 ${dropped}개는 기록에 넣지 못했습니다. 그 부분에 무엇이 있었는지는 모르니, 없었다고 말하지 말고 확인하지 못했다고 말하세요.]`,
    },
    ...out,
  ];
};
