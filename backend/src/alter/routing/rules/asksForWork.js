/**
 * Altsis에서 저장·보내기·바꾸기를 시키는 말인가. 글만 써 달라는 말·묻는 말·보여 달라는 말은 아니다.
 * 챗봇 넘김(routes/alterTurnSkill.js chatHandoff)과 에이전트 계획 카드(runners/chat/planTurn.js)가 같은 판정을 쓴다.
 * 낱말은 intent.js의 정규식을 그대로 쓰고 새 규칙을 더하지 않는다.
 */
import { CHANGE_VERB_RE, asksToShowOnly, isQuestionOrComplaint } from "./intent.js";

export const asksForWork = (message) =>
  CHANGE_VERB_RE.test(String(message || "")) && !isQuestionOrComplaint(message) && !asksToShowOnly(message);
