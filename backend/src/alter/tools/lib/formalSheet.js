/** 낼 기안 양식 하나를 읽어 채울 자리·결재선·학교 작성 규칙을 글로 만든다. submit_form_response와 턴 앞 찾기(filingSeed.js)가 같이 쓴다. */
import { loadWritingRules, writingRulesText } from "../../../services/schoolWritingRules.js";
import { dayKey, zoneOf } from "../../core/time.js";
import { lineText, nameOf } from "./formalPeople.js";
import { proposalBodyNote } from "../../core/exemplars.js";
import { formalGuide } from "./formalResponse.js";
import { lastApprovalLine, respondCandidates } from "./respondTarget.js";

/** 이보다 많은 후보는 답에 늘어놓지 않는다. */
const ASK_NAMES = 8;

export const formalFacts = async (ctx, hit) => ({
  candidates: await respondCandidates(ctx, hit),
  writer: ctx.user.userName || ctx.user.userId,
  today: dayKey(ctx.now instanceof Date ? ctx.now : new Date(), zoneOf(ctx)),
  now: ctx.now instanceof Date ? ctx.now : new Date(),
  zone: zoneOf(ctx),
});

export const rulesFor = (ctx) =>
  (ctx.deps?.writingRules || loadWritingRules)({ academyId: ctx.academyId, schoolId: ctx.school?._id, userId: ctx.user._id, about: `${ctx.taskRequest || ""} ${ctx.userMessage ?? ctx.message ?? ""}` });

export const formalSheet = async (ctx, hit, facts) => {
  const [known, last, rules] = await Promise.all([facts || formalFacts(ctx, hit), lastApprovalLine(ctx, hit.form), rulesFor(ctx)]);
  return formalGuide(hit.form, known.candidates, last, [writingRulesText(rules), proposalBodyNote(ctx.userMessage ?? ctx.message ?? "")].filter(Boolean).join("\n"));
};

/** 같은 턴에 같은 값으로 다시 부른 카드. 고칠 것이 없는데 되풀이하다 고리가 멈췄다(2026-12-26 forms tf-outside). */
export const sameCardNote = (ctx, input) => {
  if (!ctx.turnFacts) return "";
  const key = JSON.stringify(input);
  const same = ctx.turnFacts.formalCard === key;
  ctx.turnFacts.formalCard = key;
  return same ? "앞 카드와 똑같은 내용입니다. 카드는 그대로 떠 있으니 이 도구를 다시 부르지 말고 지금 답을 쓰세요. " : "";
};

/** 카드를 낸 뒤 스스로 고칠 때의 안내. 데이터 칸 밖에 싣는다(agent/toolGuide.js). */
export const FORMAL_FIX =
  "넘긴 내용이 학교 작성 규칙이나 요청과 어긋나면(빠진 첫 줄 문구, 이 문서에 맞지 않는 회람) 사용자에게 고칠지 묻지 말고 제목은 그대로 둔 채 고쳐서 이 도구를 한 번 더 부르세요. 앞 카드가 바뀝니다. 맞으면 다시 부르지 마세요. 다시 부른 일이나 고친 과정은 답에 적지 마세요.";

export const clausesOf = (...texts) => texts.join("\n").split(/[.,!?\n]/);
/** 사용자가 결재선을 두고 한 말 한 마디. 비워 두라는 뜻인지는 모델이 가른다(leaveOrAsk). */
const TALK_CHARS = 60;
const LINE_NAME = "결재선";
const SIGNER_NAME = "결재자";
export const lineTalk = (ctx) => (clausesOf(ctx.userMessage ?? ctx.message ?? "", ctx.userHeard ?? "").find((part) => part.includes(LINE_NAME) || part.includes(SIGNER_NAME)) || "").trim().slice(0, TALK_CHARS);
/**
 * 결재자를 모를 때 할 일(턴 앞 안내). 결재선을 두고 한 말이 있는데도 「모르는 결재자는 물으세요」를 앞에 실어, 카드 뒤에 묻지 말라고 해도 24턴 가운데 9번 돌려 물었다(69묶음, line9).
 */
export const signerAsk = (talk) =>
  talk
    ? `결재선은 사용자가 「${talk}」라고 이미 말했습니다. 그대로 두라거나 정하지 않겠다는 말이면 approvers 없이 부르고, 답에서도 결재자를 묻거나 이름을 권하지 마세요. 꼭 필요한데 모르는 사실만 한 번에 물으세요.`
    : "말하지 않았고 지난 결재선도 없는 결재자, 꼭 필요한데 모르는 사실만 한 번에 물으세요.";

/**
 * 결재선을 두고 한 말의 꼴은 끝이 없다(「비워 둬」·「따로 지정하지 않을게」·「그냥 두세요」, #2847 57·58·61묶음). 말마다 규칙을 더하지 않고 그 말을 옮겨 뜻으로 가르게 한다.
 * 묻는 안내를 조건과 함께 붙여 두었더니 세 턴 내내 다시 물었다(64묶음). 결재선 말을 했으면 묻는 안내는 싣지 않는다.
 */
// 하지 말라는 말만 적었더니 「그대로 둬」에는 「정해 주시면 넣어 다시 만들겠습니다」라고 했다(69묶음). 적을 문장을 글자 그대로 준다.
const leaveOrAsk = (talk, seats) =>
  `사용자는 결재선을 두고 「${talk}」라고 이미 말했습니다. 결재선에 대해서는 답에 이 한 문장만 글자 그대로 적고 아무 말도 덧붙이지 마세요: 「결재선은 말씀대로 두었고, 비어 있는 자리(${seats})가 있어 임시 저장 카드입니다.」 후보 이름, 정해 달라는 말, 정해 주면 바꾸겠다는 말은 모두 다시 묻는 말입니다. 사용자의 말이 누구로 할지 골라 달라거나 채워 달라는 부탁일 때만 이 문장 대신 자리 이름을 들어 물으세요.`;
/**
 * 카드를 낸 뒤 모델에게만 주는 사실(forms 측정). 카드에 든 결재선·회람과 뺀 열을 적어 주지 않으면 답이 카드와 달랐다:
 * 없는 결재자를 결재선에 적고, 뺀 규격 열을 「정보 없음으로 적었다」고 했다. 어긋난 곳을 스스로 찾고도 고칠지 물어서, 바로 고치게 한다.
 */
export const formalAnswerNote = (built, candidates = [], asked = false, talk = "") =>
  [
    "카드에는 넘긴 본문이 들어갔고, 「끝.」·담당자·결재자·시행일은 자동으로 채워졌습니다.",
    built.trimmed.length ? `말하지 않아 모르는 값뿐인 표 열(${built.trimmed.join(", ")})은 자동으로 빠져 카드에 없습니다. 답의 표에서도 그 열을 빼고, 「정보 없음」으로 적었다고 하지 마세요. 필요하면 알려 달라고만 하세요.` : "",
    built.line.length ? `카드에 든 결재선 전부: 「${lineText(built.line)}」.` : "",
    built.circulation.length ? `회람은 ${built.circulation.map((one) => one.userName).join(", ")}입니다.` : "",
    built.unknownCirculation?.length ? `회람 후보에 없거나 바꿀 수 없어 뺀 이름: ${built.unknownCirculation.map((one) => `「${one}」`).join(", ")}. 사용자가 말한 이름이면 답에 한 문장으로 알리고, 스스로 넣은 이름이면 말하지 마세요. 그것 때문에 다시 부르지 마세요.` : "",
    "금액의 한글 읽기(금…원)는 카드에 있으니 답에 옮겨 적지 마세요.",
    built.unpicked.length && asked ? `결재자(${built.unpicked.join(", ")})는 이미 물었거나 사용자가 비워 두라고 한 자리입니다. 누구로 할지 다시 묻지 말고 후보도 다시 늘어놓지 마세요. 비어 있어 임시 저장 카드라는 것만 한 문장으로 적으세요.` : "",
    built.unpicked.length && !asked ? `결재자(${built.unpicked.join(", ")})를 몰라 비워 두었습니다. ask_user는 부르지 마세요. ${talk ? leaveOrAsk(talk, built.unpicked.join(", ")) : `답 끝에 누구로 할지 한 번만 물으세요${candidates.length && candidates.length <= ASK_NAMES ? `(후보: ${candidates.map(nameOf).join(", ")})` : ""}. 알려 주면 넣어서 제출 카드로 바꾼다고 하세요.`}` : "",
    built.draft ? "누르면 임시 저장만 되고 결재에 올라가지 않습니다." : "누르면 바로 제출되어 첫 결재자에게 갑니다. 저장이 아니라 제출이라고 적으세요.",
  ].filter(Boolean).join(" ");
