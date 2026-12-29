/**
 * 대화 기록에서 뽑는 글(runAlterAgent.js에서 옮김). 도구가 앞 대화를 근거로 삼을 때 쓴다.
 */
import { TAG_SAVED } from "./pendingCard.js";

/** 대화 기록에서 마지막 Alter 답(앞부분 4000자). */
export const lastAssistantText = (history) => {
  if (!Array.isArray(history)) return "";
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const row = history[i];
    if (row?.role === "assistant" && row.content) return String(row.content).slice(0, 4000);
  }
  return "";
};

/** 앞 대화에서 오간 글(최근 12개, 끝 8000자). 쓰기 도구가 고른 보드가 대화에 나온 것인지 본다(#1194). */
export const heardText = (history) =>
  Array.isArray(history) ? history.slice(-12).map((row) => (typeof row?.content === "string" ? row.content : "")).join("\n").slice(-8000) : "";

/** 앞 대화에서 사용자가 카드를 눌러 저장한 답들의 글. 쓰기 도구가 이미 저장한 것을 다시 담는지 본다. */
export const savedCardText = (history) =>
  Array.isArray(history) ? history.filter((row) => row?.role === "assistant" && String(row.content || "").includes(TAG_SAVED)).map((row) => row.content).join("\n").slice(-8000) : "";

/** 앞 대화에서 사용자가 한 말만. 앞 답에 Alter가 적은 「오늘」을 사용자가 말한 것으로 보지 않을 때 쓴다. */
export const saidText = (history) =>
  Array.isArray(history) ? history.filter((row) => row?.role === "user").map((row) => String(row.content || "")).join("\n").slice(-8000) : "";
