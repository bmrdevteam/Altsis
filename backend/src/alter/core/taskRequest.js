/**
 * 이번 턴의 일이 처음 시작된 요청. 되묻기 카드(ask_user)에 고른 답은 "[Muse 시험] 게시판"처럼 보기 이름만 오므로,
 * 바로 앞 Alter 말이 되묻기였으면 그 앞 사용자 요청과 이번 답을 함께 본다(#787: 보드를 고른 뒤 누른 카드가
 * "저장한 글을 보여 줘"를 잊음). 되묻기가 여러 번 이어지면 처음 요청까지 거슬러 간다.
 */
const ASKED_RE = /\[보인 보기\]/;
const MAX_HOPS = 4;

export const taskRequest = (message, history) => {
  const now = String(message || "").trim();
  if (!Array.isArray(history) || !history.length) return now;
  const parts = [now];
  let i = history.length - 1;
  for (let hop = 0; hop < MAX_HOPS && i >= 1; hop += 1) {
    const asked = history[i];
    if (asked?.role !== "assistant" || !ASKED_RE.test(String(asked?.content || ""))) break;
    const before = history[i - 1];
    if (before?.role !== "user" || !String(before?.content || "").trim()) break;
    parts.unshift(String(before.content).trim());
    i -= 2;
  }
  return parts.filter(Boolean).join("\n");
};
