/**
 * 되묻기 카드(ask_user)를 저장 가능한 모양으로 줄인다. 모양이 틀리면 저장하지 않는다.
 * 대화 저장(alterConversations.appendAlterTurn)이 답 메시지의 ask로 쓴다.
 */
import { isAiTaskKind } from "../alter/aiTask/contract.js";
import { cleanSayMap } from "../alter/core/say.js";

export const normalizeAskCard = (ask) => {
  if (!ask || typeof ask !== "object") return null;
  const text = (value, max) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
  // 질문은 줄을 지킨다. 줄을 이어 붙이면 다시 연 대화에서 목록이 한 덩어리가 되고, 답 글의 같은 질문과 달라 두 번 보였다.
  const question = String(ask.question || "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, 600)
    .trimEnd();
  const options = (Array.isArray(ask.options) ? ask.options : [])
    .map((item) => ({
      label: text(item?.label, 60),
      description: text(item?.description, 120) || undefined,
      // 계획 카드의 「진행」 ref는 계획 전체(agent/agentPlan.js encodePlan, 기록 줄 상한 3000자)라 길다.
      ref: text(item?.ref, 3000) || undefined,
      // 챗봇 넘김 카드의 스킬 칩 보기(routes/alterTurnSkill.js screenSkillOffer): 누르면 그 칩으로 계획 카드를 띄운다.
      skill: /^[a-z][a-z-]{1,40}$/.test(String(item?.skill || "")) ? String(item.skill) : undefined,
      // 도구가 만든 보기의 이름·설명 종류(다른 언어 화면용). 누르면 보내는 값은 label 그대로다.
      i18n: cleanSayMap(item?.i18n, ["label", "description"]),
    }))
    .filter((item) => item.label)
    .slice(0, 6);
  // 보기 하나도 카드다(계획 카드 「진행」, 챗봇 「에이전트로」): 화면 askCardOf와 같다. 둘 이상만 받으면 다시 열 때 사라졌다.
  if (!question || options.length < 1) return null;
  const facts = text(ask.facts, 200);
  return {
    id: text(ask.id, 32),
    question,
    ...(facts ? { facts } : {}),
    // 도구가 만든 카드의 질문·사실 줄 종류(다른 언어 화면용). Alter가 지은 카드에는 없다.
    ...(cleanSayMap(ask.i18n, ["question", "facts"]) ? { i18n: cleanSayMap(ask.i18n, ["question", "facts"]) } : {}),
    options,
    multiple: ask.multiple === true,
    allowText: ask.allowText !== false,
    ...(ask.decideForMe === true ? { decideForMe: true } : {}),
    // 계획 카드의 「AI 작업 요청」으로 맡길 결과물(agent/agentPlan.js planAiTaskKind).
    ...(isAiTaskKind(ask.aiTask) ? { aiTask: ask.aiTask } : {}),
    // 계획 카드 줄(agent/agentPlan.js planRows): 할 일·자리·자료.
    ...(ask.plan && text(ask.plan.task, 60)
      ? { plan: { task: text(ask.plan.task, 60), ...(text(ask.plan.place, 40) ? { place: text(ask.plan.place, 40) } : {}), ...(text(ask.plan.sources, 40) ? { sources: text(ask.plan.sources, 40) } : {}) } }
      : {}),
  };
};
