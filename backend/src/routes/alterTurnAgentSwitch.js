/**
 * 에이전트를 쓰지 않는 턴. 까닭은 둘이다: 학원이 에이전트를 껐거나(Academy.alterAgentEnabled, 플랜 화면),
 * 사용자가 「에이전트로 이어서 할까요?」에 쓰지 않겠다고 답했다. 이때 챗봇은 넘김 카드를 다시 내지 않고 할 수 있는 데까지 답한다.
 * 모델 없이 되는 일(화면·보드 열기, 일정·설정 카드, 그림 카드)은 두 경우 모두 그대로 된다.
 */
import { HANDOFF_QUESTION, HANDOFF_STAY } from "../alter/core/handoffWords.js";
import { pickedWith, withMore } from "../alter/core/cardAnswer.js";
import { say } from "../alter/core/say.js";
import { asksForWork } from "../alter/routing/rules/asksForWork.js";
import { routeTurn } from "../alter/routing/routeTurn.js";
import { CHAT_HANDOFF_MARK } from "../services/alterChatBoundary.js";
import { SKILL_IDS } from "../services/aiDrafts/kernel/ids.js";

const NO = "아니";
const REPLY_CHARS = 12;

const textOf = (row) => String(row?.content || "").trim();
const asksHandoff = (row) => row?.role === "assistant" && textOf(row).includes(HANDOFF_QUESTION);
const refuses = (text) => pickedWith(text, HANDOFF_STAY) !== null || text.startsWith(NO);
/** 카드에 단추 대신 짧게 적은 답(「괜찮아요」). 새 일을 시키는 말이면 아니다. */
const shortReply = (text) => text.length <= REPLY_CHARS && !routeTurn({ message: text }).skill && !asksForWork(text);

/** 이 대화에서 에이전트를 쓰지 않겠다고 했는가. 한 번 거절하면 그 대화에서는 다시 묻지 않는다. */
export const declinedAgent = (message = "", history = []) => {
  const rows = (Array.isArray(history) ? history : []).filter((row) => textOf(row));
  const before = rows.some((row, at) => row.role === "user" && asksHandoff(rows[at - 1]) && refuses(textOf(row)));
  const text = String(message).trim();
  return before || (asksHandoff(rows.filter((row) => row.role === "assistant").pop()) && (refuses(text) || shortReply(text)));
};

/** 「챗봇으로 답하기」를 누른 턴이면 카드 앞의 부탁(덧붙인 말 포함). 아니면 받은 말 그대로. */
export const askedBefore = (message = "", history = []) => {
  const more = pickedWith(String(message).trim(), HANDOFF_STAY);
  const rows = Array.isArray(history) ? history : [];
  const at = rows.map((row) => row?.role).lastIndexOf("assistant");
  if (more === null || !asksHandoff(rows[at])) return message;
  const asked = rows.slice(0, at).filter((row) => row?.role === "user" && textOf(row)).pop();
  return asked ? withMore(textOf(asked), more) : message;
};

/**
 * 이 턴에 에이전트를 쓰지 않는 까닭. 쓸 수 있으면 "".
 * 학생 모드는 제 스위치가 따로 있고, 확인 카드에서 이어지는 남은 단계는 이미 허락받은 일이라 끝까지 한다.
 * @returns {"" | "off" | "declined"}
 */
export const agentStop = ({ academy, registration, resume = null, runAs, message, history } = {}) => {
  if (resume || registration?.role === "student") return "";
  if (academy?.alterAgentEnabled === false) return "off";
  return runAs === SKILL_IDS.CHAT || pickedWith(String(message || "").trim(), HANDOFF_STAY) !== null ? (declinedAgent(message, history) ? "declined" : "") : "";
};

/** 에이전트로 돌 턴을 챗봇이나 고른 초안 스킬이 받게 바꾼다. 이미지 스킬은 그림 카드만 내므로 그대로 둔다. */
export const withoutAgent = (turn, stop) => {
  if (!stop || turn.runAs !== SKILL_IDS.AGENT || turn.skill === SKILL_IDS.IMAGE_DRAFT) return turn;
  if (turn.skill === SKILL_IDS.FORM_RESPONSE_DRAFT) return { ...turn, runAs: turn.skill };
  return { skill: SKILL_IDS.CHAT, chipSkill: "", customSkillId: "", runAs: SKILL_IDS.CHAT };
};

const stopWords = (stop) => say(stop === "off" ? "say.turn.agentOff" : "say.turn.chatOnly");

/** 챗봇이 그래도 넘김 표시를 적었으면 표시를 지운다. 남는 글이 없으면 무엇을 하면 되는지 말한다. */
export const withoutMark = (result, stop) => {
  if (!stop || !String(result?.text || "").includes(CHAT_HANDOFF_MARK)) return result;
  const text = result.text.split(CHAT_HANDOFF_MARK).join("").trim();
  if (text) return { ...result, text };
  const words = stopWords(stop);
  return { ...result, text: words.text, said: [words.i18n] };
};

/** 칩이 못 하는 일의 거절 글. 에이전트를 껐으면 넘김을 묻는 말 대신 그 사정을 말한다. */
export const refusalText = (text, stop) => (stop === "off" ? text.split(HANDOFF_QUESTION).join(stopWords(stop).text) : text);
