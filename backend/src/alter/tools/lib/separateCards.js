/**
 * 단계마다 따로 승인해 달라는 요청(#1364). "두 글을 쓰되 각 단계는 따로 승인할 수 있게 해 줘"가
 * "2가지를 함께 저장합니다" 카드 하나로 묶여 첫 단계만 누를 수 없었다. 화면은 한 답에 카드 하나만 보이므로,
 * 둘째 쓰기부터는 함께 담지 않고 첫 카드의 남은 단계로 붙인다. 첫 카드를 누르면 이어서 그 단계의 새 카드가 나오고,
 * 사용자는 그 카드를 누르거나 취소할 수 있다(자동 승인 없음). 계획 검증은 core/stepPlan.js buildPlan을 그대로 거친다.
 */

import { askedByUser, buildPlan, ownWords } from "../../core/stepPlan.js";
import { setPlan } from "../../skills/confirmationStore.js";

const keep = ({ fresh, show, input }) => ({ ...(fresh ? { fresh } : {}), ...(show ? { show } : {}), ...(input ? { input } : {}) });
/** 계획을 다시 만들 때 넘길 앞 단계(도구·목적·말). */
export const stepsOf = (plan) => (plan?.steps || []).map(({ tool, purpose, quote }) => ({ tool, purpose, quote }));
/** 다시 만든 계획의 앞 단계에 원래 표시를 되붙인다. */
export const keepFlags = (plan, steps) => steps.map((one, i) => ({ ...one, ...(plan?.steps?.[i] ? keep(plan.steps[i]) : {}) }));
const flat = (text) => String(text || "").replace(/\s+/g, "");
const SEPARATE = ["따로승인", "각각승인", "하나씩승인", "따로따로승인", "단계마다승인", "따로확인", "각각확인", "카드를따로", "따로누르", "각각누르"];

/** 사용자 말이 단계마다 따로 승인하라고 하는가. */
export const wantsSeparateCards = (own) => SEPARATE.some((word) => flat(own).includes(word));

/** 사용자 말을 단계로 나눈 조각: 줄, 「1)」「2.」 번호, 문장 끝. */
const pieces = (own) =>
  String(own || "")
    .split(/\n|(?=\s\d{1,2}[).]\s)|(?<=[.!?])\s+/)
    .map((one) => one.trim())
    .filter((one) => one.length >= 2);

/** 이 쓰기를 시킨 사용자 말 조각: 입력의 글자 값(제목 등)이 든 조각. 80자를 넘으면 앞 80자(그래도 사용자 말 안). */
export const quoteFor = (own, input = {}) => {
  const values = Object.values(input)
    .filter((value) => typeof value === "string" && value.trim().length >= 4 && !/^[a-f0-9]{24}$/i.test(value))
    .sort((a, b) => b.length - a.length);
  for (const value of values) {
    const piece = pieces(own).find((one) => flat(one).includes(flat(value)) || flat(value).includes(flat(one)));
    if (piece) {
      const quote = piece.slice(0, 80).trim();
      if (askedByUser(quote, own)) return quote;
    }
  }
  return "";
};

/**
 * 따로 승인해 달라는 요청의 둘째 이후 쓰기를 첫 카드의 남은 단계로 붙인다. 붙였으면 모델에게 줄 결과, 아니면 null.
 * 이어 하는 턴, 첫 카드가 없는 턴, 사용자 말에서 이 쓰기를 시킨 조각을 못 찾은 때는 null(예전대로 함께 담음).
 */
export const deferAsSeparate = async (ctx, tool, item, kindOf) => {
  const turn = ctx?.writeTurn;
  const own = ownWords(ctx || {});
  if (!turn?.issued || !turn.cardId || turn.planRef || !wantsSeparateCards(own)) return null;
  const quote = quoteFor(own, item.input);
  if (!quote) return null;
  const step = { tool: tool.name, purpose: String(item.summary || item.title).replace(/\s+/g, " ").slice(0, 80).padEnd(2, "."), quote };
  const earlier = stepsOf(turn.plan);
  const built = buildPlan({ steps: [...earlier, step], own, toolKind: kindOf });
  if (!built.ok || built.plan.steps.at(-1).status !== "pending") return null;
  // 앞 단계의 표시(따로 쓴 새 글·보여 주기)는 다시 만든 계획에도 남긴다. 이 단계는 앞 카드가 저장한 대상과 상관없는
  // 새 쓰기(fresh)이고, 첫 턴에 도구가 검증한 입력을 같이 둔다. 이어 하는 턴이 사용자 말을 다시 풀지 않고 그 입력을 쓴다.
  built.plan.steps = keepFlags(turn.plan, built.plan.steps).map((one, i) => (i === earlier.length ? { ...one, fresh: true, input: item.input } : one));
  await setPlan(ctx.academyId, turn.cardId, built.plan);
  turn.plan = built.plan;
  turn.separate = (turn.separate || 0) + 1;
  return {
    summary: `사용자가 단계마다 따로 승인하라고 해서 이 쓰기(${item.summary})는 지금 카드에 담지 않고 다음 단계로 붙였습니다. 사용자가 지금 카드를 누르면 이어서 이 단계의 새 확인 카드가 나오고, 그 카드는 따로 누르거나 취소할 수 있습니다. 아직 저장하지 않았습니다.`,
    readOnly: true,
  };
};
