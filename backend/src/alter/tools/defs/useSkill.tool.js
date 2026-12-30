/**
 * One dispatch entry. Read tools stay on their own names.
 * The handler does not run a draft until the confirmation plan says so.
 */

import { COPY_IS_TOOL, DOCUMENT_ELSEWHERE, copiesInsteadOfDraft, keepsQuestions, screenDraftSkill, withConversation } from "../../skills/screenDraft.js";
import { z } from "zod";
import { dispatchTurn } from "../../skills/dispatch.js";
import { isCourseEvaluationDraft, isFilingRequest, isResponseFormRequest, postsToBoard, wantsNewImage } from "../../routing/rules/intent.js";
import { defineTool } from "../defineTool.js";
import { priorFormEditContext } from "../lib/priorFormDraft.js";
import { adminFormNoResponsesText, screenAdminForm } from "../lib/adminForms.js";
import { namedOtherActivity } from "../lib/editableActivity.js";
import { quoteWith } from "../../core/particle.js";
import { makersLine } from "../../core/makers.js";
import { withOpenDocument } from "../lib/openDocument.js";
import { USE_SKILL_IDS } from "../../skills/dispatchSkills.js";
import { putFormFilesTurn } from "../lib/formResponseDraftTarget.js";
import { DRAFT_BASES, ownShare, ownWords, sourceDraftDone, sourceDraftTurn } from "../../skills/sourceDrafts.js";

/**
 * use_skill의 skillId는 고를 수 있는 id(USE_SKILL_IDS)만 받는다.
 * 2026-12-19 테트리스 사례: skillId가 아무 글자나 받는 칸이라 모델이 없는 스킬을 지어 불렀고, 「요청한 기능을 찾지
 * 못했습니다」를 받은 뒤 한 번은 못 한다고 끝내고 한 번은 업무 갈래를 넷 열었다.
 */
export { USE_SKILL_IDS };

/**
 * 고를 수 없는 스킬을 불렀을 때(입력 형식을 지키지 않는 제공자) 모델에게 돌려줄 말. 「못 찾았다」로 끝내지 않고
 * 이번 턴에 실린 도구 가운데 결과물을 만드는 도구를 알려 그 도구로 다시 하게 한다.
 */
export const unknownSkillText = (skillId, makers = []) => {
  const line = makersLine(makers);
  return [
    `「${String(skillId || "").slice(0, 40)}」라는 스킬은 없습니다. use_skill이 고르는 것은 ${USE_SKILL_IDS.join(", ")}뿐입니다.`,
    line
      ? `글로 된 결과물(문서·웹 페이지·게임·코드 등)은 스킬이 아니라 이미 실린 도구로 만듭니다: ${line}. 요청한 결과물이 여기에 맞으면 그 도구를 지금 부르세요. 스킬을 찾지 못한 것을 사용자에게 「할 수 없다」로 전하지 마세요.`
      : "요청한 결과물을 만드는 도구가 이번 턴에 없으면 그 까닭을 한 문장으로 말하세요.",
  ].join(" ");
};

export const NOT_ASKED_IMAGE =
  "사용자가 이번 말에서 그림을 만들어 달라고 하지 않았습니다. 이미지를 만들지 않았습니다. 첨부한 이미지는 그대로 보고 설명하거나, 무엇을 도와줄지 ask_user로 물어보세요.";

/** 문항은 그대로 두고 제목·설명만 바꾼 활동 초안을 화면에 넣지 않고 돌려보내는 말(#1222 46R). */
export const TITLE_DESC_CARD =
  "문항은 그대로이고 제목·설명만 바뀌는 일이라 화면 초안으로 넣지 않았습니다(화면 초안은 화면의 「저장」을 누르기 전에는 저장되지 않습니다). edit_activity의 title·description으로 확인 카드를 내세요. 마감·공개 같은 설정도 바꾸면 change_setting 카드를 함께 내세요.";

export const FILING_GUIDE =
  "새 양식을 만들지 않았습니다. 신청서나 기안은 학교에 이미 있는 양식에 내용을 써서 냅니다. 해당 양식(예: 조퇴신청서)을 열면 그 화면에서 응답 초안을 써 드릴 수 있습니다. 새 양식을 만들려면 \"양식을 새로 만들어 줘\"라고 말씀해 주세요.";

/** 답을 받는 신청서·설문을 관리자 양식(form-draft)으로 만들려 할 때 돌려보내는 말(#756). */
export const RESPONSE_FORM_IS_ACTIVITY =
  "관리자 양식(form-draft)을 만들지 않았습니다. 이 스킬은 시간표·강의계획서·출력 양식 설계용이라, 정하지 않으면 시간표 양식이 되어 요청에 없는 시간표 선택 칸이 붙습니다. 이름·날짜처럼 사람에게 답을 받는 신청서·설문은 보드 활동입니다. create_activity로 사용자가 말한 문항만 담아 비공개로 만드세요(어느 보드인지 모르면 ask_user로 물으세요). 요청에 없는 문항·안내 문구를 덧붙이지 마세요.";

export const BOARD_POST_IS_WRITE_POST =
  "문서 초안(document-draft)을 만들지 않았습니다. 게시판에 글을 써 달라는 말이라 write_post로 그 보드에 비공개 초안 글을 올리는 확인 카드를 내세요. 사용자가 준 제목 표시(예: [Muse 시험])는 제목에 그대로 두세요. 어느 보드인지 모르면 ask_user로 물으세요.";

export const ACTIVITY_ELSEWHERE =
  "활동 초안을 만들지 않았습니다. 지금 화면은 활동 편집 화면이 아니라 초안을 반영할 곳이 없습니다. 활동·퀴즈·설문은 create_activity로 문항까지 채워 보드에 비공개로 만드세요.";

/** 열린 원본이 아닌 다른 활동을 이름으로 가리킨 고치기(#1353). 화면 초안은 열린 활동에만 들어간다. */
export const otherActivityText = (title) =>
  `활동 초안을 만들지 않았습니다. 사용자가 이름으로 가리킨 활동 ${quoteWith(title, "은/는")} 지금 열린 활동이 아닙니다. 화면 초안은 열린 활동에 반영되니, edit_activity로 그 활동(이름 「${title}」)을 고치는 확인 카드를 내세요.`;

export const ACTIVITY_EDITOR_UNREAD =
  "열린 활동의 지금 문항을 화면에서 받지 못해 초안을 만들지 않았습니다(만들면 문항이 바뀌거나 사라질 수 있음). 화면을 새로 고친 뒤 다시 요청해 달라고 하세요.";

/** 응답 초안은 사용자 말로 「결재·회람만」인지 본다(#1313). 모델이 고쳐 쓴 request에는 「초안 작성」이 붙어 전체 칸을 썼다. */
export const withUserAsk = (skillId, ctx, runCtx) =>
  skillId === "form-response-draft" && ctx?.userMessage ? { ...runCtx, pageContext: { ...runCtx.pageContext, userAsk: String(ctx.userMessage) } } : runCtx;

/**
 * 활동 초안 스킬에 넘길 화면 문맥. 화면이 보낸 지금 양식이 있으면 다듬기(refine)로, 지금 양식이 비어 있으면 새 작성으로.
 * 저장된 활동(formId)이 열려 있는데 지금 양식을 받지 못했으면 만들지 않는다.
 */
export const activityDraftContext = (pageContext = {}) => {
  const page = pageContext && typeof pageContext === "object" ? pageContext : {};
  const editor = page.activityEditor && typeof page.activityEditor === "object" ? page.activityEditor : null;
  if (!editor) return page.formId ? { error: ACTIVITY_EDITOR_UNREAD } : { pageContext: page };
  const fields = Array.isArray(editor.fields) ? editor.fields : [];
  const title = String(editor.title || "");
  const hasCurrent = Boolean(title.trim()) || fields.length > 0;
  return {
    pageContext: {
      ...page,
      writeMode: hasCurrent ? "refine" : "create",
      currentTitle: title,
      currentDescription: String(editor.description || ""),
      currentFields: fields,
      currentSettings: editor.settings || {},
      currentRubrics: Array.isArray(editor.rubrics) ? editor.rubrics : [],
      ...(editor.access ? { currentAccess: editor.access } : {}),
    },
  };
};

const useSkill = defineTool({
  name: "use_skill", mcp: "off",
  label: "만들기",
  description:
    "발표·시트·홈페이지·평가 글·양식 초안을 만드는 스킬을 호출합니다. 읽기 조회는 각 읽기 도구를 쓰세요. 확인 없이 저장하지 않습니다. 조퇴 기안, 신청서 작성처럼 이미 있는 양식에 내용을 써서 내는 요청에는 form-draft를 부르지 말고, 그 양식을 보드에서 열면 응답 초안을 쓸 수 있다고 안내하세요.",
  input: z
    .object({
      skillId: z.enum(USE_SKILL_IDS),
      request: z.string(),
      course: z.string().max(80).optional().describe("수업 평가 초안이면 그 수업 이름"),
      material: z
        .string()
        .max(1000)
        .describe("사용자가 결과물에 넣으라고 준 내용(이 말과 앞 대화에서 나온 값). 할 수 있는지만 묻고 내용을 주지 않았으면 빈 문자열"),
      basis: z
        .enum(DRAFT_BASES)
        .optional()
        .describe("deck·sheet·site-draft의 바탕. new 이번 말로 새로, talk 앞 대화에서 정리한 내용으로 새로, open 지금 화면에 열린 것을 고침"),
      alone: z.boolean().optional().describe("deck·sheet·site-draft: 이번 말에서 할 일이 이 초안 하나뿐이고 따로 답할 물음이 없으면 true(카드를 보이고 바로 끝냄)"),
      missing: z
        .array(z.string().max(40))
        .max(5)
        .optional()
        .describe("form-response-draft: 이 글(기안·신청서)에 꼭 들어가야 하는데 사용자 말·화면에 없는 사실(예: 병원비면 진료일·금액). 지어내지 말고 여기에 적으면 초안 전에 묻습니다. 다 있으면 빈 배열"),
      files: z.boolean().optional().describe("form-response-draft: 이 대화에 올린 파일을 응답의 파일 칸에 넣어 달라고 했거나 첨부가 빠졌다고 하면 true. 파일만 넣는 일이면 material은 빈 문자열"),
    })
    .strict(),
  makes: "발표(슬라이드)·시트(수식이 든 표)·홈페이지",
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  meta: {
    kind: "draft",
    channel: "tool",
    confirmation: "none",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: [
    "사용자가 시간표·출력 '양식'을 설계해 달라고 분명히 말할 때만 use_skill skillId form-draft, 그림·차트·일러스트는 use_skill skillId generate_image 를 호출하세요. 일반 문서는 write_document입니다. 발표 자료·PPT·슬라이드는 use_skill skillId deck-draft, 시트·엑셀이나 수식이 든 표는 sheet-draft, 무엇을 소개하든 홈페이지는 site-draft로 어느 화면에서든 만듭니다. 발표 대본처럼 읽는 글은 write_document, 눌러서 쓰는 앱·게임은 make_web_app, 간단한 표는 답에 바로 씁니다.",
    "request에는 사용자의 요청 문장을 그대로 적으세요. 확인 카드가 돌아오면 같은 스킬을 다시 호출하지 마세요.",
    "채점 요청: use_skill skillId assessment-grade(request에 학생 이름). 채점 화면에 초안을 넣고 확정은 교사가 합니다.",
    "수업 평가 글(세특·멘토평가 등) 초안은 어느 화면에서든 use_skill skillId evaluation-draft, course에 수업 이름. 서버가 그 수업 평가 표를 읽어 초안을 만들고, 선생님이 그 수업 평가 화면에서 확인·저장합니다.",
    "사용자가 앞선 결과를 묻거나(어디에 넣었나요?) 불만을 말하면 use_skill을 부르지 말고 대화 기록으로 답하세요. 시·에세이·편지·인사말 같은 글은 답에 바로 쓰고, document-draft는 보드 글 편집 화면에서 그 글을 채우거나 스타일을 바꿀 때만 씁니다. 게시판에 글을 써 달라면 write_post입니다. form-draft는 시간표·출력 양식 설계에만 씁니다.",
    "앞 문서·대화 내용을 그림으로 그려 달라면 generate_image의 request에 그 내용의 제목과 핵심을 요약해 적으세요. '위 내용' 같은 말만 넘기지 마세요.",
    "학교 데이터(학생 수, 성적, 출석 등)로 차트를 그려 달라면 먼저 읽기 도구로 실제 숫자를 찾고, generate_image의 request에 그 숫자와 항목 이름을 함께 적으세요. 숫자를 찾지 못했으면 그림을 만들지 말고 그렇다고 답하세요. 숫자를 지어내지 마세요.",
  ],
  include: () => true,
  async handler(ctx, rawInput) {
    if (!ctx?.skillGate) {
      return { summary: "이 대화에서는 스킬을 호출할 수 없습니다.", readOnly: true };
    }
    // 열린 편집기가 초안 종류를 정한다. 활동 편집 화면에서 "설문에 문항 추가"를 양식(form-draft)으로 만들면
    // 카드의 「양식에 반영」이 넣을 곳이 없어 아무 일도 하지 않았다(#814). 그 화면의 활동 초안으로 바꾼다.
    // 보드 화면의 「양식」은 활동이다(#1194). 다만 신청서 내기와 이 대화의 양식 초안 고치기는 아래에서 양식 그대로 다룬다.
    if (!USE_SKILL_IDS.includes(String(rawInput?.skillId || ""))) {
      const makers = (typeof ctx.turnFacts?.makers === "function" ? ctx.turnFacts.makers() : []).filter((one) => one.name !== "use_skill");
      const text = unknownSkillText(rawInput?.skillId, makers);
      return {
        summary: text,
        error: text,
        display: "만들 도구를 다시 고르는 중",
        readOnly: true,
        // 결과물을 만드는 도구가 하나면 그 도구로 되돌린다(redo 계약: 답만 쓰고 끝내면 한 번 되돌림).
        ...(makers.length ? { redo: true, ...(makers.length === 1 ? { redoWith: makers[0].name } : {}) } : {}),
      };
    }
    const heard = `${ctx.userMessage ?? ctx.message ?? ""} ${rawInput?.request || ""}`;
    const asForm = rawInput?.skillId === "form-draft";
    const filing = asForm && isFilingRequest(ctx.message || rawInput.request);
    const priorFormEdit = asForm && !filing ? priorFormEditContext(ctx.pageContext, heard) : null;
    const input = filing || priorFormEdit ? rawInput : screenDraftSkill(rawInput, ctx.pageContext, heard);
    const putFiles = putFormFilesTurn(ctx, input);
    if (putFiles) return putFiles;
    // 모델이 신청서·기안 작성 요청을 새 양식 설계로 잘못 고르는 일을 막는다.
    const openAdminForm = screenAdminForm(ctx.pageContext);
    if (filing) {
      // 지금 연 관리자 양식에 응답을 내라는 말이면 그 양식은 응답을 받지 않는다(#1195: 응답 제출이 양식 초안 카드가 됨).
      return {
        summary: openAdminForm ? adminFormNoResponsesText(openAdminForm) : FILING_GUIDE,
        readOnly: true,
      };
    }
    // 이 대화에서 만든 양식 초안을 고치라는 말이면 그 초안을 바탕으로 고친다(#804). 새 양식 만들기가 아니다.
    // 신청서·설문처럼 답을 받는 양식은 보드 활동이다. 열린 관리자 양식을 다듬는 경우만 form-draft로 둔다(#756).
    // 양식 목록 화면도 form-editor라 새 신청 양식이 시간표 초안이 됐다(#1194). 열린 양식이 있을 때만 빼 준다.
    if (
      !priorFormEdit &&
      input.skillId === "form-draft" &&
      !openAdminForm &&
      isResponseFormRequest(`${ctx.userMessage ?? ctx.message ?? ""} ${input.request || ""}`)
    ) {
      return { summary: RESPONSE_FORM_IS_ACTIVITY, error: RESPONSE_FORM_IS_ACTIVITY, redo: true, redoWith: "create_activity", readOnly: true };
    }
    // 「공지를 게시판에 써 줘」는 보드 글쓰기다. 문서 초안을 만들면 게시판을 다시 고르고 새 글 화면으로 옮겨 손으로
    // 저장해야 했다(#844). 보드 글 편집 화면에서 그 글을 채우는 때만 문서 초안으로 둔다.
    if (
      input.skillId === "document-draft" &&
      ctx.pageContext?.pageType !== "document" &&
      postsToBoard(`${ctx.userMessage ?? ctx.message ?? ""} ${input.request || ""}`)
    ) {
      return { summary: BOARD_POST_IS_WRITE_POST, error: BOARD_POST_IS_WRITE_POST, redo: true, redoWith: "write_post", readOnly: true };
    }
    // 문서 편집 화면이 아니면 이 초안을 넣을 곳이 없고 앞 대화도 모른다(#2857). 칩으로 고른 턴은 사용자가 정한 것이라 둔다.
    if (input.skillId === "document-draft" && ctx.pageContext?.pageType !== "document" && ctx.skillGate?.chip?.id !== "document-draft") {
      return { summary: DOCUMENT_ELSEWHERE, error: DOCUMENT_ELSEWHERE, redo: true, redoWith: "write_document", readOnly: true };
    }
    // 사진만 올렸거나 그림을 말하지 않았는데 이미지 생성을 부르는 일을 막는다(앞 턴이 그림이었어도).
    if (input.skillId === "generate_image" && !wantsNewImage(ctx.userMessage ?? ctx.message ?? "")) {
      return { summary: NOT_ASKED_IMAGE, readOnly: true };
    }
    // 활동 초안은 활동 편집 화면에서만 반영된다. 다른 화면에서는 미리보기만 남으니 보드에 바로 만드는 도구로 보낸다.
    if (input.skillId === "activity-draft" && ctx.pageContext?.pageType !== "activity") {
      return { summary: ACTIVITY_ELSEWHERE, readOnly: true };
    }
    let runCtx = priorFormEdit ? { ...ctx, pageContext: priorFormEdit } : ctx;
    let request = input.request || ctx.message;
    // 활동 복사를 활동 초안으로 부르면 열린 원본이 바뀐다(#1423). 복제 카드로 보낸다.
    if (copiesInsteadOfDraft(input.skillId, `${ctx.userMessage ?? ctx.message ?? ""} ${input.request || ""}`)) {
      return { summary: COPY_IS_TOOL, error: COPY_IS_TOOL, redo: true, redoWith: "copy_activity", readOnly: true };
    }
    // 활동 편집 화면: 화면이 보낸 지금 양식(activityEditor)을 다듬기 초안의 바탕으로 넘긴다(#765).
    // 예전에는 채팅에서 부른 초안이 지금 문항을 못 받아 새 설문을 지어내거나 문항을 "기존 문항" 자리표시로 바꿨다.
    if (input.skillId === "activity-draft") {
      const other = await namedOtherActivity(ctx, ctx.userMessage ?? ctx.message ?? "");
      if (other) {
        const text = otherActivityText(other.form?.title || "");
        return { summary: text, error: text, redo: true, redoWith: "edit_activity", readOnly: true };
      }
      const prepared = activityDraftContext(ctx.pageContext);
      if (prepared.error) return { summary: prepared.error, readOnly: true };
      runCtx = { ...ctx, pageContext: prepared.pageContext };
    }
    const source = sourceDraftTurn(input, ctx.pageContext, ctx.heard);
    if (source?.stop) return { summary: source.stop, readOnly: true };
    if (source) runCtx = { ...ctx, pageContext: source.page };
    runCtx = withConversation(input.skillId, withOpenDocument(input.skillId, withUserAsk(input.skillId, ctx, runCtx)), String(ctx.heard || "").slice(-8000));
    let skillId = input.skillId;
    const said = `${ctx.userMessage ?? ctx.message ?? ""} ${input.request || ""}`;
    // 세특·멘토평가 초안을 채점으로 잘못 고르면 엉뚱한 채점 화면 길을 안내했다(2026-12-11 하루 평가).
    if (skillId === "assessment-grade" && !ctx.pageContext?.grading?.formId && isCourseEvaluationDraft(said)) {
      skillId = "evaluation-draft";
    }
    // 평가 탭이 열려 있지 않으면 그 수업의 평가 문맥은 dispatch 문맥 단계가 서버에서 만든다(evaluationDraftTarget).
    // 채점 응답 고르기는 dispatch 문맥 단계가 한다(gradingTarget.js resolveGradingContext, 규칙 분기와 같은 길).
    const material = String(input.material || "").trim();
    if (material && !request.includes(material)) request = `${request}\n(넣을 내용: ${material})`;
    request = [request, ownWords(skillId, ctx.userMessage ?? ctx.message, request), source ? ownShare(skillId, ctx.userMessage ?? ctx.message) : ""].filter(Boolean).join("\n");
    const result = await dispatchTurn({
      skillId,
      request,
      skillGate: ctx.skillGate,
      ctx: runCtx,
      academyId: ctx.academyId,
      hints: { course: input.course || "", material: input.material, missing: input.missing },
    });
    if (skillId === "activity-draft" && keepsQuestions(runCtx.pageContext, result.draft)) {
      return { summary: TITLE_DESC_CARD, error: TITLE_DESC_CARD, redo: true, redoWith: "edit_activity", readOnly: true, ...(result.usage ? { usage: result.usage } : {}) };
    }
    const done = sourceDraftDone(source, result, { alone: input.alone === true, language: ctx.turnLanguage, message: ctx.userMessage ?? ctx.message });
    return {
      summary: `${result.text}${done.note}`,
      ...(done.endWith ? { endWith: done.endWith } : {}),
      draft: result.draft,
      confirmation: result.confirmation,
      // 넣을 내용이 없어 칸을 되묻는 경우: ask가 있으면 루프가 모델을 다시 부르지 않고 턴을 끝낸다.
      ...(result.ask ? { ask: result.ask } : {}),
      readOnly: true,
      // 스킬 실행기가 쓴 토큰을 이 턴 합계에 더한다(runAgentLoop가 data.usage를 센다).
      ...(result.usage ? { usage: result.usage } : {}),
    };
  },
});

export default useSkill;
