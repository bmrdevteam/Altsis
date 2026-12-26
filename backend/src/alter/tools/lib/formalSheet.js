/** 낼 기안 양식 하나를 읽어 채울 자리·결재선·학교 작성 규칙을 글로 만든다. submit_form_response와 턴 앞 찾기(filingSeed.js)가 같이 쓴다. */
import { loadWritingRules, writingRulesText } from "../../../services/schoolWritingRules.js";
import { dayKey, zoneOf } from "../../core/time.js";
import { formalGuide } from "./formalResponse.js";
import { lastApprovalLine, respondCandidates } from "./respondTarget.js";

export const formalFacts = async (ctx, hit) => ({
  candidates: await respondCandidates(ctx, hit),
  writer: ctx.user.userName || ctx.user.userId,
  today: dayKey(ctx.now instanceof Date ? ctx.now : new Date(), zoneOf(ctx)),
});

export const rulesFor = (ctx) =>
  (ctx.deps?.writingRules || loadWritingRules)({ academyId: ctx.academyId, schoolId: ctx.school?._id, userId: ctx.user._id, about: `${ctx.taskRequest || ""} ${ctx.userMessage ?? ctx.message ?? ""}` });

export const formalSheet = async (ctx, hit, facts) => {
  const [known, last, rules] = await Promise.all([facts || formalFacts(ctx, hit), lastApprovalLine(ctx, hit.form), rulesFor(ctx)]);
  return formalGuide(hit.form, known.candidates, last, writingRulesText(rules));
};
