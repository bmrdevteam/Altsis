/**
 * 루프 뒤 후처리 단계 목록(#875). runAlterAgent.js에 이어 있던 손질을 순서 그대로 옮겼다.
 * 단계마다 { name, needsModel, applies?, run }:
 * - needsModel: 모델을 다시 부를 수 있는 단계(자체 검토·다시 쓰기). 기록에서 단계별 호출 수를 센다.
 * - applies(state, env): 먼저 보는 조건. 없으면 늘 run.
 * - run(state, env): state를 고쳐 돌려준다. state = { result, draftReview, text }
 *
 * env: { input, ctx, skillGate, mode, reviewGenerate, onEvent, now, schoolName, labels, writeTools, turnFacts, writeTurn }
 */
import { earlierDocs, isTextDoc, mapDocs } from "../../core/draftBundle.js";
import { priorDocFromHistory, revisesDoc } from "../../core/draftEdit.js";
import { recordSkillAudit } from "../../skills/auditPort.js";
import { seoulNowLabel } from "../../../services/alterAgentProtocol.js";
import { calendarLines, issueDateLabel } from "../../core/koDates.js";
import { pinSchoolName, withMeetingDate, withSelfName, withSender } from "../../core/docContracts.js";
import { ensureGeneralAdvice, ensureGivenMaterialReview, ensureRecommendation } from "../../core/adviceContract.js";
import { dropGuideSourceLabel } from "../../core/answerFormat.js";
import { notePastedInstruction } from "../../core/pastedInstructions.js";
import { askLineFor, reviewDraft } from "../reviewDraft.js";
import { fixStrayScript } from "../strayScript.js";
import { turnLanguage } from "../turnLanguage.js";
import { answerAsDocument, inlineShortDraft, isMessageBodyAnswer, withoutDocMark } from "../inlineDraft.js";
import { heardText, saidText } from "../historyText.js";
import { clearDeadline } from "../../core/dateBound.js";
import { dropDraftEcho, polishAnswer, polishDraft, userAsSubject } from "../outputCheck.js";
import { answerOutcome } from "../cannotAnswer.js";
import { CANDIDATE_CARD_STEP } from "../candidateCard.js";
import { DAY_ANSWER_STEP } from "../dayBriefFill.js";
import { matchGivenNotes } from "../givenNotesCheck.js";
import { fixTableSums } from "../tableSumCheck.js";
import { OUTCOME_STEP } from "../outcomeCheck.js";
import { emptyAnswerText } from "../../core/emptyAnswer.js";
import { givenSchool, underGivenSchool } from "../../core/givenSchool.js";
import { hostSchool, signedSchool, unnamedSchool, withOfficialSender, withoutOwnSign } from "../../core/docSender.js";
import { withAcidOrder } from "../../routing/rules/acidOrder.js";
import { writesFromRecord } from "../../routing/rules/fromRecord.js";
import { quotedNames } from "../../core/quotedName.js";
import { proseField } from "../../core/webPage.js";
import { zoneOf } from "../../core/time.js";

const OUTCOME_AUDIT = {
  cannot: { decision: "cannot", reasonCode: "capability_gap" },
  partial: { decision: "partial", reasonCode: "partial_answer" },
  denied: { decision: "deny", reasonCode: "SCOPE_DENIED" },
};

const noCard = (result) => !result.draft && !result.ask && !result.confirmation;
const appendLine = (text, line) => `${String(text || "").trim()}\n\n${line}`.trim();

/** 사용자가 말한 다른 학교의 문서면 그 학교 이름, 아니면 "". */
const schoolOf = ({ said, doc, schoolName }) =>
  givenSchool(said, schoolName) ||
  hostSchool({ said, title: doc.title, content: String(doc.content || ""), schoolName }) ||
  signedSchool({ said, content: String(doc.content || ""), schoolName });

/**
 * 이 문서에 적을 우리 학교 이름. 앞 문서가 관리용 낱말 없이 「햇살중학교」라고 썼으면 고친 문서도 그렇게 둔다: 화면 이름으로 맞추다가
 * 부탁하지 않은 제목이 「시험용 햇살중학교 회의록」으로 바뀌었다(#3223 149~151묶음).
 */
const ownName = (prior, schoolName) => {
  const full = String(schoolName || "").trim();
  const bare = full.split(/\s+/).at(-1);
  const wrote = `${prior?.title || ""}\n${prior?.content || ""}`;
  return bare && wrote.includes(bare) && !wrote.includes(full) ? bare : schoolName;
};

/** @type {{ name: string, needsModel: boolean, applies?: Function, run: Function }[]} */
export const POST_STEPS = [
  // 이름이 여럿 맞았는데 글로만 되물었으면 후보 카드를 붙인다(#796). 카드가 생기면 아래 글 고쳐 쓰기는 건너뛴다.
  CANDIDATE_CARD_STEP,
  {
    // 짧은 꼴을 정한 요청(문자 한 줄, 3줄로)의 짧은 문서는 카드 대신 답으로 준다.
    name: "inline-draft",
    needsModel: false,
    run: (state, env) => {
      const { result } = state;
      const marked = env.mode === "chat" ? withoutDocMark(result.text, !noCard(result)) : null;
      if (marked) {
        result.text = marked.text;
        if (marked.doc) {
          result.draft = { kind: "document", ...marked.doc, docType: "general", writeMode: "create" };
          result.text ||= `「${marked.doc.title}」 문서 초안을 만들었습니다.`;
          return state;
        }
      }
      const inline = inlineShortDraft(result.draft, env.input.message, priorDocFromHistory(env.input.history, env.input.message)?.content);
      if (inline) {
        result.text = withSender({ text: inline, title: result.draft.title, request: env.input.message, schoolName: env.schoolName, inline: true });
        result.draft = null;
      } else if (noCard(result) && isMessageBodyAnswer(result.text, env.input.message)) {
        // 문서 도구 없이 답으로 바로 준 짧은 글도 같은 발신 손질을 받는다.
        result.text = withSender({ text: result.text, request: env.input.message, schoolName: env.schoolName, inline: true });
      } else if (noCard(result) && env.mode === "chat") {
        // 반대로, 문서 요청에 문서 본문을 답에 통째로 쓴 경우 문서 초안으로 옮긴다(결과 꼴은 코드가 정함).
        const doc = answerAsDocument(result.text, env.input.message);
        if (doc) {
          result.draft = { kind: "document", title: doc.title, content: doc.content, docType: "general", writeMode: "create" };
          result.text = `「${doc.title}」 문서 초안을 만들었습니다. 카드에서 미리 보고 PDF나 마크다운으로 받을 수 있어요.${doc.note ? `\n\n${doc.note}` : ""}`;
        }
      }
      return state;
    },
  },
  {
    // 대화에서 만든 문서·활동 초안은 한 번 더 읽고 고쳐 쓴다(자체 검토). 비용은 이 턴의 사용량에 더한다.
    name: "review-draft",
    needsModel: true,
    applies: (state, env) => Boolean(state.result.draft && env.mode === "chat" && env.reviewGenerate && env.input.reviewDrafts !== false),
    run: async (state, env) => {
      const { result } = state;
      const { input, now, onEvent, turnFacts } = env;
      const reviewOf = (draft, emit) => {
        const prior = priorDocFromHistory(input.history, input.message, draft?.title);
        return reviewDraft({
          draft,
          request: input.message,
          generate: env.reviewGenerate,
          emit,
          facts: {
            today: `${seoulNowLabel(now, zoneOf(env.ctx))}\n${calendarLines(now, { zone: zoneOf(env.ctx) })}`,
            // 사용자가 말한 학교가 있으면 그 학교다. 로그인한 학교 이름이 빠졌다고 넘겨, 말한 학교의 발신을 바꿨다(2026-12-29 ch-06d).
            schoolName: schoolOf({ said: [input.message, saidText(input.history)].join("\n"), doc: draft, schoolName: env.schoolName }) || env.schoolName,
            // 안내문의 발행일(쓰는 날). 모델이 셈하지 않게 코드가 정한다.
            issueDate: issueDateLabel(now, zoneOf(env.ctx)),
            classRecords: turnFacts.classRecords,
            // 이번 턴에 도구로 읽은 자료. 검토가 초안의 일정·이름을 '자료에 없는 사실'로 지우지 않게 넘긴다.
            evidence: result.evidence || [],
            // 앞 대화와 첨부 파일. 앞에서 정한 날짜·시각을 근거 없는 값으로 지우지 않게(#2852).
            settled: { history: input.history, files: input.files },
            // 앞 문서를 고친 초안이면 무엇이 바뀌었는지(코드가 견준 것). 검토가 요청하지 않은 곳을 다시 바꾸지 않게.
            edit: (draft === result.draft && turnFacts.docEdit) || null,
            prior: prior?.content || "",
            revised: revisesDoc(input.message, prior, draft),
            told: result.text,
            lived: writesFromRecord(input.message, saidText(input.history)),
          },
        });
      };
      // 한 턴에 만든 앞 문서도 같은 검토를 받는다: 세 학생의 글 가운데 마지막 글만 고쳐져 서명과 지어낸 말이 저마다 달랐다(2026-12-29 ch-52a).
      const [reviewed, ...others] = await Promise.all([
        reviewOf(result.draft, typeof onEvent === "function" ? onEvent : undefined),
        ...earlierDocs(result.draft).map((doc) => (isTextDoc(doc) ? reviewOf(doc) : { draft: doc })),
      ]);
      if (others.length) reviewed.draft = { ...reviewed.draft, earlier: others.map((one) => one.draft) };
      result.draft = reviewed.draft;
      state.draftReview = reviewed.review;
      // 초안에 넣을 사실(문의처·신청 방법)이 없으면 본문에 자리표시를 두지 않고 답 끝에서 묻는다.
      const askLine = askLineFor(state.draftReview, { reply: turnLanguage({ ctx: env.ctx, input }) });
      if (askLine && !String(result.text || "").includes(askLine)) result.text = appendLine(result.text, askLine);
      return state;
    },
  },
  {
    // 한국어 글에 다른 문자 낱말이 섞였으면 그 낱말만 바로잡는다(드물 때만 모델을 한 번 더 부른다).
    name: "stray-script",
    needsModel: true,
    applies: (state, env) => Boolean(env.mode === "chat" && env.reviewGenerate),
    run: async (state, env) => {
      const { result } = state;
      const { message } = env.input;
      if (result.text) result.text = await fixStrayScript({ text: result.text, message, generate: env.reviewGenerate });
      const field = proseField(result.draft);
      if (field && typeof result.draft[field] === "string") {
        const fixed = await fixStrayScript({ text: result.draft[field], message, generate: env.reviewGenerate });
        if (fixed !== result.draft[field]) result.draft = { ...result.draft, [field]: fixed };
      }
      return state;
    },
  },
  {
    // 남의 부탁에 어떻게 할지 물었는데 첫머리에 권하는 말이 없으면 도구로 확인한 사실로 한 번 고쳐 쓴다.
    // 일반 방법을 물었는데 대상만 되물었으면 일반 조언으로(#760), 적어 준 내용을 점검하지 않았으면 그 내용으로(#790).
    name: "advice-contract",
    needsModel: true,
    applies: (state, env) => Boolean(env.mode === "chat" && env.reviewGenerate && state.result.text && noCard(state.result)),
    run: async (state, env) => {
      const { result } = state;
      const { message } = env.input;
      const generate = env.reviewGenerate;
      result.text = await ensureRecommendation({ answer: result.text, message, generate, evidence: (result.evidence || []).join("\n") });
      result.text = await ensureGeneralAdvice({ answer: result.text, message, generate });
      result.text = await ensureGivenMaterialReview({ answer: result.text, message, generate });
      // 적어 준 관찰 메모로 쓴 글(세특·종합의견)은 메모와 대조해, 바뀌거나 없던 일을 걷는다.
      result.text = await matchGivenNotes({ text: result.text, message, history: env.input.history, generate });
      result.text = await fixTableSums({ text: result.text, generate });
      return state;
    },
  },
  {
    // 사용자에게 나가는 글은 코드가 마지막으로 손본다: 틀린 요일, 도구 이름 같은 내부 말.
    name: "polish-draft",
    needsModel: false,
    applies: (state) => Boolean(state.result.draft),
    run: (state, env) => {
      state.result.draft = mapDocs(state.result.draft, (draft) => {
        const polished = polishDraft(draft, { now: env.now, zone: zoneOf(env.ctx), labels: env.labels, request: env.input?.message, heard: saidText(env.input?.history) });
        return proseField(polished) === "content" ? { ...polished, content: withAcidOrder(polished.content, [env.input?.message, saidText(env.input?.history)].join("\n")) } : polished;
      });
      return state;
    },
  },
  {
    // 받는 사람에게 나가는 문서는 보낸 학교를 코드가 남긴다(검토가 빼먹거나 짧은 요청이라 건너뛴 경우).
    name: "document-sender",
    needsModel: false,
    applies: (state) => [state.result.draft, ...earlierDocs(state.result.draft)].some((doc) => proseField(doc) === "content" && typeof doc.content === "string"),
    run: (state, env) => {
      const { result } = state;
      const { input, now, schoolName } = env;
      const send = (doc) => {
        if (typeof doc.content !== "string") return doc; // 앞 문서와 함께 만든 발표·시트·홈페이지
        const dated = withMeetingDate({ text: doc.content, title: doc.title, request: input.message, now, zone: zoneOf(env.ctx) });
        const named = withSelfName({
          text: dated,
          title: doc.title,
          request: input.message,
          name: env.ctx.user?.userName,
          student: env.skillGate?.actor?.student === true,
        });
        // 학교 이름은 화면 이름 그대로(#777: 영어 문서에 지어 적은 영문명·관리용 낱말 뺀 이름).
        const said = [input.message, saidText(input.history)].join("\n");
        const other = schoolOf({ said, doc: { title: doc.title, content: named }, schoolName });
        const priorDoc = priorDocFromHistory(input.history, input.message, doc.title);
        const prior = priorDoc?.content;
        const own = ownName(priorDoc, schoolName);
        const unnamed = !other && unnamedSchool({ said, message: input.message, schoolName });
        const signed = unnamed
          ? withoutOwnSign(named, { schoolName, prior })
          : withSender({ text: underGivenSchool(named, schoolName, other), title: doc.title, request: input.message, schoolName: other || own });
        const sent = withOfficialSender(signed, { schoolName: other || own, said, prior, known: Boolean(other) });
        const content = other ? sent : pinSchoolName(sent, own);
        const title = typeof doc.title === "string" && !other ? pinSchoolName(doc.title, own) : doc.title;
        return content !== doc.content || title !== doc.title ? { ...doc, content, title } : doc;
      };
      result.draft = mapDocs(result.draft, send);
      return state;
    },
  },
  {
    // 카드가 이미 본문을 보여 주므로 말풍선이 본문을 다시 적었으면 지운다.
    name: "drop-draft-echo",
    needsModel: false,
    run: (state) => {
      const { result } = state;
      const draftBody = result.draft?.content ?? result.draft?.description;
      if (result.text && typeof draftBody === "string") result.text = clearDeadline(dropDraftEcho(result.text, draftBody), draftBody);
      return state;
    },
  },
  // 하루·한 주 정리 답의 꼴: 첫 줄 기간(#901), 본문을 옮기다 뺀 칸(daybrief2 r9).
  DAY_ANSWER_STEP,
  // 턴 결과 상태를 서버가 정해 싣고, 답이 그 상태와 어긋나면(카드 전 「저장했습니다」 등) 한 번 고친다(계획 2단계).
  // 카드에 없는 사용자 일도 여기서 밝힌다(#1494 #1720).
  OUTCOME_STEP,
  {
    // "할 수 없다"고 답한 대화는 빠진 기능 후보로 남긴다(학원 소유자 Alter 감사 화면). 결과가 없을 때만 본다.
    // 내용을 건네며 일부만 확인할 수 없다고 짚은 답은 "일부만 답함"으로 따로 남긴다(#964).
    name: "outcome-audit",
    needsModel: false,
    run: (state, env) => {
      const { result } = state;
      const { ctx } = env;
      // 되묻기 카드만 붙은 답은 못 한다는 말일 수 있어 본다(#964: LMS 발송). 초안·확인 카드는 해낸 답이다.
      const outcome = env.mode === "chat" && !result.draft && !result.confirmation ? answerOutcome(result.text) : "answered";
      if (outcome !== "answered") {
        recordSkillAudit({
          academyId: ctx.academyId,
          userId: String(ctx.user?._id || ""),
          role: ctx.skillGate?.actor?.role || "",
          skillId: "agent",
          kind: "answer",
          // 권한·학교 범위 거절은 거절(deny)로 센다(#1055). 못 함·일부만 답함과 감사 화면에서 갈린다.
          ...OUTCOME_AUDIT[outcome],
        });
      }
      return state;
    },
  },
];

/**
 * 답을 다듬을 때 손대지 않을 글: 도구가 「」로 준 이름과, 사용자가 따옴표로 준 글 가운데 숫자가 든 것(#1183).
 * 사용자가 '12월15일 저녁 점검용 양식입니다.'처럼 따옴표로 준 문장에 요일을 끼우면 사용자가 정한 글이 아니다.
 */
export const keptVerbatim = (verbatim, message) => [
  ...(Array.isArray(verbatim) ? verbatim : []),
  ...quotedNames(message).filter((text) => /\d/.test(text)),
];

/** 사용량을 알린 뒤 마지막으로 다듬는 답 글. 모델을 부르지 않는다. */
export const FINAL_TEXT_STEP = {
  name: "final-text",
  needsModel: false,
  run: (state, env) => {
    const { result } = state;
    const { input, ctx } = env;
    // 사용자가 "내가"라고 한 말을 답이 "제가"로 옮기면 사용자로 되돌린다.
    let text = result.text
      ? userAsSubject(dropGuideSourceLabel(polishAnswer(result.text, { now: env.now, zone: zoneOf(env.ctx), labels: env.labels, keep: keptVerbatim(result.verbatim, input.message), request: input.message, heard: heardText(input.history), told: saidText(input.history) }), input.message), {
          message: input.message,
          student: ctx.skillGate?.actor?.student === true,
        })
      : emptyAnswerText(result, turnLanguage({ ctx, input }) === "en");
    // 붙여 넣은 글 속에 답하는 쪽에게 보내는 지시가 있으면, 따르지 않은 것을 답이 짚게 한다(짚지 않았을 때만).
    if (result.text && !result.ask && !result.confirmation) {
      text = notePastedInstruction({ answer: text, message: input.message, english: turnLanguage({ ctx, input }) === "en" });
    }
    state.text = text;
    return state;
  },
};
