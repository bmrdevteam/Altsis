/**
 * 이번 턴의 일이 처음 시작된 요청. 되묻기 카드(ask_user)에 고른 답은 "[Muse 시험] 게시판"처럼 보기 이름만 오므로,
 * 바로 앞 Alter 말이 되묻기였으면 그 앞 사용자 요청과 이번 답을 함께 본다(#787: 보드를 고른 뒤 누른 카드가
 * "저장한 글을 보여 줘"를 잊음). 되묻기가 여러 번 이어지면 처음 요청까지 거슬러 간다.
 */
import { QUICK_ASK_TAIL } from "../../core/handoffWords.js";
import { FILING_ASK_TAIL } from "../../tools/lib/filingAsk.js";

const ASKED_RE = /\[보인 보기\]/;
// 응답 초안이 빠진 사실을 물은 답(alterFormResponseAsk.js)도 되묻기다. 그 답만 온 턴이 처음 요청을 잊지 않게.
const askedBefore = (content) => ASKED_RE.test(content) || content.includes(FILING_ASK_TAIL) || content.includes(QUICK_ASK_TAIL);
const MAX_HOPS = 4;

export const taskRequest = (message, history) => {
  const now = String(message || "").trim();
  if (!Array.isArray(history) || !history.length) return now;
  const parts = [now];
  let i = history.length - 1;
  // 화면은 이번 말까지 기록 끝에 붙여 보낸다(historyForSkill). 그 줄은 건너뛰고 앞 Alter 말부터 본다.
  if (history[i]?.role === "user" && String(history[i]?.content || "").trim() === now) i -= 1;
  for (let hop = 0; hop < MAX_HOPS && i >= 1; hop += 1) {
    const asked = history[i];
    if (asked?.role !== "assistant" || !askedBefore(String(asked?.content || ""))) break;
    const before = history[i - 1];
    if (before?.role !== "user" || !String(before?.content || "").trim()) break;
    parts.unshift(String(before.content).trim());
    i -= 2;
  }
  return parts.filter(Boolean).join("\n");
};
