/**
 * 답을 턴 결과 상태와 대조한다(계획 2단계). 동사 목록이 아니라 서버가 정한 상태(core/turnOutcome.js)를 기준으로,
 * 답이 그 상태와 다른 말(카드를 누르기 전인데 「저장했습니다」, 카드가 없는데 「아래 카드를 누르세요」, 사용자가 이미 눌렀다는 말)을
 * 하면 그 문장만 고친 답으로 한 번 바꾼다. 판단은 검토 모델이 하고, 코드는 결과가 답을 크게 바꾸지 않았는지만 본다.
 *
 * 대화 기록에서 앞 답 뒤에 붙는 카드 결과 줄(「[확인 카드: 사용자가 눌러 반영함]」)을 따라 쓴 것은 늘 뺀다(dropCardTags).
 */
import { dropCardTags } from "./pendingCard.js";
import { matchDocAnswer } from "./docAnswerCheck.js";
import { REQUEST_CHARS } from "./docTells.js";
import { fixTableSums } from "./tableSumCheck.js";
import { writtenIn } from "./turnLanguage.js";
import { saidText } from "./historyText.js";
import { senderLine } from "../core/docSender.js";
import { notShorterLine } from "../core/editTruth.js";
import { asksShorter, shortGoal } from "../routing/rules/intoDoc.js";
import { worksOnGiven } from "../core/givenMaterial.js";
import { fixCharCounts } from "../core/charCount.js";
import { withAcidOrder } from "../routing/rules/acidOrder.js";
import { withoutInventedSlip, withoutRetake } from "../routing/rules/earlierSlip.js";
import { withoutAlarmTalk } from "../core/tableAsk.js";
import { openCardOf } from "../core/openCard.js";
import { hasSelfTalk } from "../core/selfTalk.js";
import { matchTotals } from "../core/partsTotal.js";
import { statedLength } from "../core/docLength.js";
import { priorDocFromHistory } from "../core/draftEdit.js";
import { priorWebAppOf } from "../core/webApp.js";
import { plannedAfterCard, withLeftOut } from "./leftSteps.js";
import { OUTCOME_FACT, turnOutcome } from "../core/turnOutcome.js";
import { unwrittenEditClaims, unwrittenEditFact } from "../core/unwrittenEdit.js";
import { asksToWrite } from "../routing/rules/intent.js";
import { doneWriteClaims, unbackedCard } from "../core/unbackedLookup.js";

/** 답이 상태와 어긋날 수 있는 상태. 읽기만 한 턴의 「했다」는 실행 고리의 unbackedWrite가 쓰기 도구를 부르게 한다. */
const CHECKED = new Set(["pending", "unsaved", "asked"]);
/**
 * 읽기만 한 턴인데 답이 여전히 이번 턴에 저장을 마쳤다고 말하는가. unbackedWrite 되돌림은 한 턴에 한 번이라,
 * 되돌린 뒤에도 모델이 같은 「바꿨습니다」를 쓰면 그대로 나갔다(#1767 49R). 그때만 검토 모델이 기록에 맞게 고친다.
 */
// 카드가 하나도 없는 턴에 「카드로 만들어 드렸습니다」도 같다: 실행 고리의 되돌림 뒤에도 남으면 그 문장만 고친다(2026-12-19 성경 읽기 앱).
const claimsUnbacked = (outcome, text, { firstTurn, given, prior, message }) => outcome?.state === "read" && (doneWriteClaims(text, { given, message }).length > 0 || unbackedCard({ text, firstTurn, prior, asksNew: asksToWrite(message) }).length > 0);
const OK_WORDS = new Set(["OK", "ok", "Ok", "\"OK\"", "OK."]);

const SYSTEM = [
  "너는 학교 업무 도우미의 답을 서버 기록과 대조하는 검사기다.",
  "서버 기록이 이번 턴에 실제로 일어난 일이다. 답이 이 기록과 다르게 말하는 문장이 있는지 본다:",
  "- 아직 저장·게시·변경·삭제·전송되지 않았는데 이미 한 것처럼 말함(예: 「올렸습니다」, 「바꿨어요」, 「등록되었습니다」)",
  "- 확인 카드가 떠 있는데 카드의 일을 「잡았습니다」, 「설정하였습니다」처럼 끝난 일로 말함. 뒤에 「누르면 저장됩니다」를 붙여도 어긋남(9회차: 「일정을 14시로 잡았습니다」)",
  "- 확인 카드가 떠 있는데 카드를 아직 만들지 않았다고 말함(카드는 이미 만들어져 떠 있고, 누르지 않았을 뿐이다)\n- 누를 확인 카드가 없는데 카드를 누르라고 함, 만든 카드가 없는데 카드로 만들었다거나 카드에서 확인하라고 함",
  "- 사용자가 카드를 이미 눌렀다고 말함",
  "- 카드에 적힌 내용과 다르게 말함(예: 카드는 비공개 초안인데 답은 「공개로 올리도록」, 카드는 공개 글인데 답은 「공개 초안」, 카드와 다른 날짜·대상·값)\n- 「카드 뒤에 이어 할 일」에 있는 일을 빠졌다거나 하지 않는다고 말함. 그 일은 카드를 누르면 이어서 확인 카드가 나온다",
  "어긋난 문장이 없으면 OK 두 글자만 쓴다.",
  "있으면 그 문장만 기록에 맞게 고친 답 전체를 쓴다(예: 「카드를 누르면 올라갑니다」, 「아직 저장하지 않았습니다」, 「…하는 확인 카드를 만들었습니다. 카드를 누르면 저장됩니다」). 나머지 문장·줄바꿈·목록·말투·언어는 한 글자도 바꾸지 않는다. 설명이나 머리말은 쓰지 않는다.",
  "앞 턴에 이미 한 일, 이번 턴에 읽거나 찾은 일, 초안을 쓴 일은 사실이므로 고치지 않는다.",
].join("\n");

/** 고친 답이 원래 답을 크게 바꾸지 않았는가(빈 답·긴 덧붙임·반 넘게 줄인 답은 받지 않는다). */
const plausible = (before, after) => {
  const a = String(before || "").trim();
  const b = String(after || "").trim();
  if (!b || b === a || hasSelfTalk(a, b)) return false;
  // 짧은 답은 고친 말(「카드를 누르면 …」)만큼 길어질 수 있어 40자 여유를 둔다.
  return b.length >= a.length * 0.6 && b.length <= a.length * 1.6 + 40;
};

/** 검토 모델에 보낼 대조 요청. */
export const outcomeCheckTurn = (outcome, answer, extra = "") => ({
  systemInstruction: SYSTEM,
  messages: [
    {
      role: "user",
      content: ["[서버 기록]", `${OUTCOME_FACT[outcome.state]}${outcome.card ? `\n카드: ${outcome.card}` : ""}${outcome.document ? `\n이번 턴에 다 쓴 ${outcome.made}(이미 사용자에게 보임): 「${outcome.document}」. 이것을 만들거나 고쳤다는 말은 사실이다.` : ""}${outcome.after ? `\n카드 뒤에 이어 할 일: ${outcome.after.join(" / ")}` : ""}${extra ? `\n${extra}` : ""}`, "", "[답]", answer].join("\n"),
    },
  ],
});

/**
 * @returns {Promise<{ text: string, changed: boolean }>}
 */
export const checkAgainstOutcome = async ({ text, outcome, generate, firstTurn = false, given = false, request = "", priorDoc = null }) => {
  const answer = String(text || "");
  // 되돌린 뒤에도 문서 없이 고쳤다고 하면 그 문장을 사실대로 바꾼다(#2979).
  const unwritten = ["read", "unsaved"].includes(outcome?.state) && unwrittenEditClaims({ text: answer, message: request, prior: priorDoc }).length > 0;
  if (!answer.trim() || !(unwritten || CHECKED.has(outcome?.state) || claimsUnbacked(outcome, answer, { firstTurn, given, prior: priorDoc, message: request })) || typeof generate !== "function") return { text: answer, changed: false };
  let out = null;
  try {
    out = await generate(outcomeCheckTurn(outcome, answer, unwritten ? unwrittenEditFact(priorDoc) : ""));
  } catch {
    return { text: answer, changed: false };
  }
  const reply = String(out?.text || "").trim();
  if (!reply || OK_WORDS.has(reply)) return { text: answer, changed: false };
  return plausible(answer, reply) ? { text: reply, changed: true } : { text: answer, changed: false };
};

/** 이 대화에서 앞서 만든 문서나 웹 문서의 글. 없으면 "". */
const priorVersion = ({ input, ctx } = {}) => priorWebAppOf(ctx)?.html || priorDocFromHistory(input?.history, input?.message)?.content || "";

/** 문서가 정한 것을 「말씀에 없던 것」이라 할 수 있는지 가릴 자료. 첨부처럼 검사기에 다 주지 못한 자료로 쓴 글과 한국어가 아닌 답에는 말하지 않는다.
 * 앞에서 여러 줄로 준 자료는 검사기에 함께 주므로(said) 막지 않는다: 메모를 준 대화를 통째로 빼 두어, 지어낸 감독 교사의 할 일과 준비물을 여섯 번 모두 알리지 않았다(2026-12-29 ch-10d·ch-02d). */
const knownFor = ({ input } = {}, result) => ({
  known: [...(input?.history || []).map((row) => (typeof row?.content === "string" ? row.content : "")), ...(result.evidence || []).filter((piece) => !String(piece).includes('"draft":'))].join("\n"),
  tells: !worksOnGiven({ files: input?.files }) && saidText(input?.history).length <= REQUEST_CHARS && writtenIn(result.text, "ko"),
});

/** 로그인한 학교·이름이 부탁한 학교의 문서에 들어갔거나, 밖으로 보내는 공문에 보내는 학교가 없으면 답 끝에 한 줄로 알린다(core/docSender.js). */
const withSenderLine = ({ text, draft }, { input, ctx, schoolName }, prior) => {
  const said = [saidText(input?.history), input?.message].join("\n");
  const line = writtenIn(text, "ko") ? senderLine({ content: draft.content, prior, said, answer: text, schoolName, userName: ctx?.user?.userName, title: draft.title, message: input?.message }) : "";
  return line ? `${text}\n\n${line}` : text;
};

/** 되묻고 끝난 턴에 먼저 만든 문서를 답이 말하지 않으면 앞에 알린다(2026-12-26 teacher tc-new-bundle: 문서 둘을 만들고 보드만 물음). */
export const withMadeDocs = (text, { outcome, draft }) => {
  if (outcome?.state !== "asked" || draft?.kind !== "document") return text;
  const titles = [...(draft.earlier || []), draft].map((doc) => String(doc?.title || "").trim()).filter(Boolean);
  if (!titles.length || titles.some((title) => String(text).includes(title))) return text;
  return `문서 ${titles.length}개를 만들었어요: ${titles.map((title) => `「${title}」`).join(", ")}. 미리보기 카드에서 볼 수 있어요.\n\n${text}`;
};

const CORRECTION = "정정할 점이 있습니다";
const EARLIER = "앞서";
const TOLD = "말씀드렸";
/**
 * 대화의 첫 답에는 바로잡을 앞말이 없다. 되돌린 초안(사용자가 못 본 글)을 앞말로 알고 쓴 정정 문장을 뺀다
 * (2026-12-26 teacher tc-record-thin: 「정정할 점이 있습니다. 앞서 확인 카드가 뜬다고 말씀드렸지만, …」).
 */
export const withoutPhantomFix = (text, firstTurn) => {
  const raw = String(text || "");
  if (!firstTurn || !raw.includes(CORRECTION)) return raw;
  const kept = raw.split("\n").map((line) =>
    line.includes(CORRECTION)
      ? line.split(/(?<=\.)\s+/).filter((one) => !one.includes(CORRECTION) && !(one.includes(EARLIER) && one.includes(TOLD))).join(" ")
      : line
  ).join("\n");
  return kept.trim() ? kept : raw;
};

/** 모델이 본 앞 대화와 떠 있던 카드. 여기 없는 말을 앞 카드에 있었다고 하면 지어낸 것이다. */
const earlierText = ({ input, ctx } = {}) => [...(input?.history || []).map((row) => (typeof row?.content === "string" ? row.content : "")), input?.message, JSON.stringify(openCardOf(ctx)?.items || "")].join("\n");

/** 후처리 단계: 상태를 정해 결과에 싣고, 카드 결과 줄을 빼고, 답이 상태와 어긋나면 한 번 고친다. */
export const OUTCOME_STEP = {
  name: "outcome-check",
  needsModel: true,
  run: async (state, env = {}) => {
    const { result } = state;
    // 표의 합계가 틀린 문서는 답과 대조하기 전에 바로잡는다.
    if (result.draft?.kind === "document" && env.mode === "chat") result.draft = { ...result.draft, content: fixCharCounts(await fixTableSums({ text: result.draft.content, generate: env.reviewGenerate })) };
    const outcome = turnOutcome({ after: plannedAfterCard(env.writeTurn?.plan), steps: result.steps, confirmation: result.confirmation, ask: result.ask, draft: result.draft, writeTools: env.writeTools });
    result.outcome = outcome;
    if (!result.text) return withLeftOut(result, env) && state;
    const text = dropCardTags(result.text);
    const firstTurn = !(env.input?.history || []).some((row) => row?.role === "assistant");
    // 서버가 지은 답(made)은 이미 사실이다. 대조에 맡기면 모델을 더 부르고, 맞는 말을 「확인 카드를 만들었습니다」로 뒤집었다(2026-12-27 시험 서버).
    const checked = env.mode === "chat" && !result.made ? await checkAgainstOutcome({ text, outcome, generate: env.reviewGenerate, given: worksOnGiven(env.input), request: env.input?.message, priorDoc: priorDocFromHistory(env.input?.history, env.input?.message), firstTurn }) : { text };
    result.text = checked.text;
    if (env.mode === "chat" && (outcome.state === "drafted" || (outcome.state === "pending" && outcome.document))) {
      const about = { request: env.input?.message, prior: priorVersion(env) };
      result.text = await matchDocAnswer({ text: result.text, draft: result.draft, ...about, said: saidText(env.input?.history), ...knownFor(env, result), self: env.ctx?.user?.userName, generate: env.reviewGenerate });
      if (result.draft?.kind === "document") {
        result.text = withSenderLine(result, env, about.prior);
        result.text = statedLength({ text: result.text, content: result.draft.content, ...about });
        const same = asksShorter(about.request) ? notShorterLine({ prior: about.prior, content: result.draft.content, goal: shortGoal(about.request, about.prior) }) : "";
        if (same) result.text = `${result.text}\n\n${same}`;
      }
    }
    if (env.mode === "chat") result.text = fixCharCounts(result.text, [result.text, result.draft?.kind === "document" ? result.draft.content : ""]);
    if (env.mode === "chat") result.text = matchTotals(result.text, result.draft?.content || priorDocFromHistory(env.input?.history, env.input?.message)?.content, env.input?.message);
    if (env.mode === "chat") result.text = withAcidOrder(withoutInventedSlip(withoutRetake(withoutPhantomFix(withoutAlarmTalk(result.text, env.input?.message), firstTurn)), earlierText(env)), earlierText(env));
    if (env.mode === "chat") result.text = withMadeDocs(result.text, { outcome, draft: result.draft });
    // 카드에도 남은 단계에도 없는 사용자 일은 상태 확인 뒤에 밝힌다(#1494 #1720). 모델 고쳐 쓰기가 지우지 않게 마지막에 붙인다.
    withLeftOut(result, env);
    return state;
  },
};
