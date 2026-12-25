/**
 * 확인 카드만 내고 끝난 턴에서, 사용자가 따옴표로 준 일 가운데 카드에도 남은 단계에도 없는 것을 답에 밝힌다(#1494 #1720).
 * 카드를 낸 쓰기 도구가 모델에게 next_steps로 붙이라고 한 번 알렸는데(tools/lib/afterSaveSteps.js missedStepsNote)
 * 모델이 붙이지 않으면, 카드를 누른 뒤 그 일은 아무 말 없이 사라졌다. 답이 「누른 뒤 이어서 할 수 있습니다」라고 해도 이어지지 않는다.
 * 남은 일을 지어 붙이지는 않는다(단계는 모델이 사용자 말에서 적어야 서버가 검증한다). 사실만 알린다.
 */
import { leftActions, uncoveredNames } from "../tools/lib/afterSaveSteps.js";
import { leftOutEdits } from "../tools/lib/courseEdits.js";

const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
/** 카드에 붙은 계획에서 아직 할 단계의 quote. 이 안의 이름은 카드를 누른 뒤 이어 한다. 건너뛴 단계는 넣지 않는다(#1833). */
export const plannedAfterCard = (plan) =>
  (plan?.steps || []).filter((one) => one.status === "pending" || one.status === "awaiting").map((one) => String(one.quote || one.purpose || ""));
const plannedQuotes = (plan) => plannedAfterCard(plan).map(squash);

export const leftOutNames = (env) => {
  const turn = env?.writeTurn;
  if (!turn?.stepsNudged || !(turn.uncovered || []).length || turn.planRef) return [];
  const now = uncoveredNames({ ...env.ctx, userMessage: env.input?.message, writeTurn: turn });
  const planned = plannedQuotes(turn.plan);
  return now.filter((name) => turn.uncovered.includes(name) && !planned.some((quote) => quote.includes(squash(name))));
};

const ACTION_TEXT = { publish: "공개로 바꾸기", remove: "지우기" };

/** 확인 카드를 낸 턴의 답에 카드에 없는 따옴표 일과 공개·지우기(#1927)를 밝힌다. 결과 확인 단계(outcomeCheck.js OUTCOME_STEP)가 마지막에 부른다. */
export const withLeftOut = (result, env) => {
  if (!result?.confirmation) return result;
  const acts = leftActions({ ...env?.ctx, userMessage: env?.input?.message ?? env?.ctx?.userMessage, writeTurn: env?.writeTurn }).map((key) => ACTION_TEXT[key]);
  const left = [...leftOutNames(env).map((name) => `「${name}」`), ...acts, ...leftOutEdits(env?.writeTurn)]; // 함께 준 다른 수업 칸(#1968)
  if (!left.length) return result;
  const line = `확인 카드에 들어 있지 않은 것: ${left.join(", ")}. 카드를 누른 뒤 이 일은 이어서 하지 않으니, 필요하면 카드를 누른 뒤 다시 말씀해 주세요.`;
  result.text = `${String(result.text || "").trim()}\n\n${line}`.trim();
  return result;
};
