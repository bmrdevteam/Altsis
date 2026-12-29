/**
 * 계획 카드 기록 읽기(agent/agentPlan.js에서 나눔). 카드 질문·보기 이름·보기 ref(계획)를 짓고 읽는다.
 * 무거운 도구 모듈을 부르지 않아 services/alterAiTask.js(「AI 작업 요청」 단추)도 부를 수 있다.
 */
import { pickedWith, withMore } from "../core/cardAnswer.js";
import { lastAssistantText } from "./historyText.js";

export const PLAN_QUESTION = "이렇게 할까요?";
export const PLAN_GO = "진행";
/** 계획 카드의 둘째 단추. 같은 계획(처음 요청)으로 내 AI 앱에 보낼 요청을 만든다(services/alterAiTask.js). 화면 aiTask.ts AI_TASK_NAME과 같다. */
export const PLAN_AI_TASK = "AI 작업 요청";
export const PLAN_MAX_STEPS = 5;
const MAX_STEPS = PLAN_MAX_STEPS;

/** 계획이 실행에 실을 도구 이름(단계 도구 + 읽기 도구). 기본 도구는 실행 쪽이 더한다. */
export const planToolNames = (plan) => [...new Set([...plan.steps.map((step) => step.tool), ...plan.reads])];

/** 카드 보기 ref: 도구 이름과 단계(도구·사용자 말)를 base64url JSON 하나로. 화면이 기록 줄 「진행(ref …)」에 그대로 적는다. */
export const encodePlan = (plan) =>
  Buffer.from(JSON.stringify({ t: planToolNames(plan), s: plan.steps.map((step) => [step.tool, step.quote]) }), "utf8").toString("base64url");

const decodePlan = (ref) => {
  try {
    const value = JSON.parse(Buffer.from(ref, "base64url").toString("utf8"));
    const tools = Array.isArray(value?.t) ? value.t.filter((name) => typeof name === "string" && /^[a-z0-9_]{1,64}$/.test(name)) : [];
    const steps = Array.isArray(value?.s)
      ? value.s
          .filter((one) => Array.isArray(one) && typeof one[0] === "string" && typeof one[1] === "string")
          .slice(0, MAX_STEPS)
          .map(([tool, quote]) => ({ tool: tool.slice(0, 64), quote: quote.slice(0, 80) }))
      : [];
    return tools.length ? { tools, steps } : null;
  } catch {
    return null;
  }
};

/** 계획 카드 답의 단계 도구 이름(측정 살핌용: 이름만, 사용자 말은 싣지 않음). 계획 카드가 아니면 null. */
export const planStepTools = (ask) => {
  const option = String(ask?.id || "").startsWith("plan-") ? ask.options?.[0] : null;
  const coded = option?.ref ? decodePlan(option.ref) : null;
  return coded ? coded.steps.map((step) => step.tool) : null;
};

const REF_RE = /\(ref ([A-Za-z0-9_-]{8,3000})\)/;

/**
 * 「진행」을 누른 턴인가. 맞으면 앞 계획 카드의 도구 이름, 단계 글, 처음 요청과 그 앞 기록을 돌려준다. 아니면 null.
 * 기록 꼴: 사용자 처음 요청 → Alter 「이렇게 할까요?\n1. …\n\n[보인 보기] 진행(ref a,b)」 → 사용자 「진행」.
 */
export const planGoFrom = (message, history = []) => planReplyFrom(message, history, PLAN_GO);
/** 계획 카드에서 「AI 작업 요청」을 누른 턴이면 처음 요청과 그 앞 기록(planGoFrom과 같은 꼴). 아니면 null. */
export const planAiTaskFrom = (message, history = []) => planReplyFrom(message, history, PLAN_AI_TASK);

const planReplyFrom = (message, history, label) => {
  const more = pickedWith(message, label);
  if (more === null) return null;
  const last = lastAssistantText(history);
  if (!last.startsWith(PLAN_QUESTION)) return null;
  const ref = REF_RE.exec(last);
  const coded = ref ? decodePlan(ref[1]) : null;
  if (!coded) return null;
  const rows = Array.isArray(history) ? history : [];
  const at = rows.map((row) => row?.role).lastIndexOf("assistant");
  const askedAt = rows
    .slice(0, Math.max(0, at))
    .map((row, i) => (row?.role === "user" && String(row.content || "").trim() && ![PLAN_GO, PLAN_AI_TASK].some((one) => pickedWith(row.content, one) !== null) ? i : -1))
    .filter((i) => i >= 0)
    .pop();
  if (askedAt == null) return null;
  const asked = rows[askedAt];
  const steps = last
    .split("\n")
    .slice(1)
    .filter((line) => /^\d+\.\s/.test(line.trim()))
    .map((line) => line.trim());
  // 실행은 처음 요청을 새로 받은 것처럼 한다: 그 앞 대화만 기록으로 넘겨, 카드와 「진행」이 되묻기 답으로 합쳐지지 않게.
  const planned = coded.steps.map((step, i) => ({ ...step, purpose: String(steps[i] || "").replace(/^\d+\.\s*/, "") || step.quote }));
  return { tools: coded.tools, steps, planned, request: withMore(asked.content, more), before: rows.slice(0, askedAt) };
};
