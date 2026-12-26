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

/** 카드를 낸 뒤 모델에게만 주는 사실. 누르면 제출되는데 「저장된다」고 답하고, 본문에 있는 금액 표기를 빠뜨렸다고 답했다(forms 측정). */
export const formalAnswerNote = (built) =>
  `카드에는 넘긴 본문이 그대로 전부 들어갔고, 「끝.」·담당자·결재자·시행일은 코드가 채웠습니다. 답에는 카드에 실제로 든 내용만 적으세요. ${
    built.draft ? "누르면 임시 저장만 되고 결재에 올라가지 않습니다." : "누르면 바로 제출되어 첫 결재자에게 갑니다. 저장이 아니라 제출이라고 적으세요."
  }`;
