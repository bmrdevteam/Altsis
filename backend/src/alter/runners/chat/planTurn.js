/**
 * 채팅 턴의 계획 단계(에이전트 계획 카드, agent/agentPlan.js). runners/chat/run.js가 모델 고리 전에 부른다.
 *
 *  - 「진행」을 누른 턴: 앞 카드의 계획을 그대로 이어받는다. 처음 요청을 다시 실행하고, 카드에 적힌 도구와 기본 도구만 싣는다.
 *    첫 저장까지만 이번 턴에 하고, 그 뒤 단계는 계획 그대로 저장 카드에 붙는다.
 *  - 일을 시키는 말(업무 갈래 + 저장·보내기·바꾸기 말, 되묻기 답 아님): 계획 호출 한 번.
 *    저장이 있거나 단계가 둘 이상이면 계획 카드로 끝내고, 읽기 한 번이면 그 도구만 실어 바로 실행한다.
 *  - 그 밖(질문·되묻기 답·남은 단계 이어 하기·학생·칩)은 null: 예전처럼 고리를 돈다.
 */
import { asksTableOnly } from "../../core/tableAsk.js";
import { depsForMode } from "../../agent/runAlterAgent.js";
import {
  OPEN_DOC_LINE,
  makePlan,
  planCardResult,
  planGoFrom,
  planGoNote,
  planGoSplit,
  planGoTools,
  planNeedsCard,
  planStepsAfterCard,
  planToolNames,
  plannableTools,
} from "../../agent/agentPlan.js";
import { sourcePlanLine } from "../../skills/sourceDrafts.js";
import { turnLanguageLine } from "../../agent/turnLanguage.js";
import { isDocEdit, priorDocFromHistory } from "../../core/draftEdit.js";
import { OPEN_TABLE_LINE, openTable } from "../../core/openTable.js";
import { openCardOf } from "../../core/openCard.js";
import { driveSaveNote } from "../../core/driveSave.js";
import { scoreCapNote } from "../../core/gradeFacts.js";
import { decidesForMe } from "../../core/decideForMe.js";
import { routeTurn } from "../../routing/routeTurn.js";
import { asksForWork } from "../../routing/rules/asksForWork.js";
import { givesInline, writesFromNotes } from "../../routing/rules/givenNotes.js";
import { writesFiling } from "../../routing/rules/intent.js";
import { holdsBack } from "../../routing/rules/writeAsk.js";
import { templateSkill } from "../../skills/work/templateSkill.js";
import { RESTYLE_PLAN_LINE, holdsRestylable } from "../../tools/lib/openDocument.js";
import { pastedPart } from "../../core/pastedInstructions.js";

// 한국어 JSON은 글자마다 토큰이 들어 단계 다섯·사용자 말 옮김에 500이 모자라 JSON이 잘렸다(2026-12-21 측정: 계획없음(SCHEMA) 3번).
const PLAN_MAX_TOKENS = 1500;

/** 계획을 세울 턴인가: 업무 갈래가 열린, 저장·보내기·바꾸기를 시키는 말이고(글만 쓰기·질문은 아님), 앞 되묻기의 답이 아니다. */
export const wantsPlan = ({ input = {}, ctx = {} } = {}) => {
  const message = String(input.message || "").trim();
  if (!message || input.writeTurn || decidesForMe(message)) return false;
  // 기안 올리기는 내용·결재선이 다 보이는 확인 카드가 곧 확인이다. 계획 카드를 앞에 두면 두 번 묻는다(2026-12-26 forms 측정).
  if (writesFiling(message)) return false;
  // 누르지 않은 카드가 있으면 그것을 고치는 말일 수 있다. 계획은 카드의 값을 몰라 저장된 것을 고치는 도구를 골랐다(#2862).
  if (openCardOf(ctx)) return false;
  // 「5번을 40점으로 올려 줘」는 배점부터 대어 볼 말이다. 계획은 그 안내(scoreCapNote)를 읽지 않아, 배점을 넘는 점수에 「진행할까요?」 카드를 냈다(#2847 52묶음).
  if (scoreCapNote(message)) return false;
  // 드라이브 저장은 manage_drive의 확인 카드 하나로 끝난다. 계획은 그 안내를 읽지 않고 자료 읽기만 골라, 문서 도구 없이 「만들 수 없다」고 답했다(2026-12-29 mt-save).
  if (driveSaveNote(message)) return false;
  // 붙여 준 자료로 하는 일과 앞 문서를 고치는 말은 바로 한다. 계획은 「채점하기」 한 줄을 되묻거나, 문서의 날짜를 정한 말에 시키지 않은
  // 일정 등록을 더했다(2026-12-26 teacher 측정). 저장은 이 뒤에도 확인 카드가 따로 묻는다.
  if (givesInline(message) || writesFromNotes(message) || isDocEdit(message, priorDocFromHistory(input.history, message))) return false;
  // 붙여 넣은 글 속 「바꿔」·「보내」는 사용자가 시킨 일이 아니다. 사용자 자신의 요청 줄만 본다.
  const pasted = pastedPart(message);
  if (!asksForWork(pasted ? message.slice(0, message.length - pasted.length) : message)) return false;
  const route = routeTurn({ message, history: input.history, pageContext: ctx.pageContext });
  return route.families.length > 0 && String(route.request || message).trim() === message;
};

/** 학원 모델로 계획 한 번. 시험용 대본·바꿔 끼운 모델(provider.generate)이면 계획하지 않는다(null). */
export const defaultComplete = (provider = {}) => {
  if (typeof provider.generate === "function" || provider.scriptedPlan || !provider.apiKey) return null;
  return async (req) => {
    const { llm } = await import("../../../services/alterLlm.js");
    const out = await llm.plain({ provider: provider.id, apiKey: provider.apiKey, model: provider.model, temperature: 0, maxTokens: PLAN_MAX_TOKENS, ...req });
    if (out?.usage && typeof provider.onComplete === "function") provider.onComplete(out.usage);
    return out;
  };
};

/** 교사가 쓸 글을 쓰는 호출은 더 깊이 생각한다(services/anthropicThinking.js withDeepThinking). 어느 스킬이 맡을지, 어느 쪽이 나은지 고르는 짧은 호출은 그대로 둔다. */
export const deepComplete = (complete) => (complete ? (req) => complete({ ...req, deep: true }) : complete);

/**
 * @returns {Promise<null | { card?: object, prepared?: object, tools?: object[], usage?: object|null }>}
 */
export const planTurn = async ({ prepared, skillGate, complete } = {}) => {
  const { ctx = {}, input = {}, provider = {} } = prepared || {};
  if ((prepared?.mode && prepared.mode !== "chat") || skillGate?.actor?.student === true) return null;
  const go = planGoFrom(input.message, input.history);
  // 앞 문서가 있으면 문서 고치기 도구도 계획에 싣는다. 없으면 날짜 하나를 바꾸는 데 문서 전체를 다시 썼다.
  const docOpen = Boolean(priorDocFromHistory(go ? go.before : input.history, go ? go.request : input.message));
  const baseDeps = { ...depsForMode("chat", ctx), docOpen, tableOnly: asksTableOnly(input.message) };
  const restylable = holdsRestylable(ctx);
  const spareTools = () => plannableTools({ baseDeps, skillGate }); // 도구가 계획에 없는 도구로 돌려보내면 여기서 연다(agent/turnTools.js)
  if (go) {
    const tools = planGoTools({ baseDeps, skillGate, names: go.tools, message: go.request, restylable });
    // 처음 요청을 새로 받은 것처럼: 메시지·사용자 말(ctx.message)을 처음 요청으로. 이번 턴은 첫 저장까지만 하고,
    // 그 뒤 단계는 계획이 정한 그대로 카드에 붙는다(모델이 적은 next_steps가 덮지 않음, tools/lib/afterSaveSteps.js).
    const split = planGoSplit(go.planned, tools);
    const writeTurn = { issued: false, planSteps: planStepsAfterCard(split.later, go.planned) };
    return {
      // plannedTools: 사용자가 계획 카드에서 「진행」을 누른 도구. 계획은 사용자 말만 읽고 짰으니, 읽은 글이 시킨 쓰기가 아니다(#2727, externalGuard).
      prepared: { ...prepared, ctx: { ...ctx, message: go.request, plannedTools: go.tools }, input: { ...input, message: go.request, history: go.before, planNote: planGoNote(split), writeTurn } },
      tools,
      spareTools,
      go: true,
    };
  }
  if (!wantsPlan({ input, ctx })) return null;
  const call = complete || defaultComplete(provider);
  if (!call) return null;
  // 템플릿을 말하지 않은 요청의 계획이 템플릿 도구를 골라 「어느 보드에 만들까요?」로 끝났다(2026-12-26 forms 측정).
  const offTopic = templateSkill.when.test(input.message) ? [] : templateSkill.tools;
  const tools = plannableTools({ baseDeps, skillGate }).filter((tool) => !offTopic.includes(tool.name));
  const openLine = [docOpen ? OPEN_DOC_LINE : openTable(input.history) ? OPEN_TABLE_LINE : "", sourcePlanLine(ctx.pageContext), restylable ? RESTYLE_PLAN_LINE : ""].filter(Boolean).join("\n\n");
  const { plan, usage, error } = await makePlan({ message: input.message, history: input.history, pageContext: ctx.pageContext, tools, complete: call, languageNote: turnLanguageLine({ ctx, input }), openLine });
  // 계획이 없으면 예전처럼 고리를 돈다. 까닭은 결과에 꼬리표로 남긴다(측정 살핌, runners/chat/run.js planMiss).
  // 바꾸라면서 바꾸지 말라는 요청(빈 계획, #2671): 이번 턴의 쓰기는 카드 전에 돌려보내 되묻게 한다(writeConfirm planConflict).
  // 계획할 저장이 없어 빈 것은 다르다: 준 일정을 새해 표로 바꿔 달라는 말이 여기 걸려 엉뚱한 설정을 되물었다(2026-12-28 시험판 ch-12d).
  if (!plan) return { ...(usage ? { usage } : {}), miss: error || "SCHEMA", ...(error === "NO_STEPS" && holdsBack(input.message) ? { prepared: { ...prepared, ctx: { ...ctx, planConflict: true } } } : {}) };
  if (planNeedsCard(plan, tools)) return { card: planCardResult(plan, usage), usage };
  // 묻지 않고 바로 하는 저장도 도구를 잘못 골랐으면 모든 도구로 한 번 더 한다(planRetry.js).
  return { tools: planGoTools({ baseDeps, skillGate, names: planToolNames(plan), message: input.message, restylable }), spareTools, usage, go: plan.steps.some((step) => tools.find((tool) => tool.name === step.tool)?.readOnly === false) };
};
