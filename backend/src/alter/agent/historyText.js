/**
 * 대화 기록에서 뽑는 글(runAlterAgent.js에서 옮김). 도구가 앞 대화를 근거로 삼을 때 쓴다.
 */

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
