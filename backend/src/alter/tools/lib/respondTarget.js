/**
 * 내 응답을 낼 활동 하나를 고르고, 지금 낼 수 있는지 서버가 제출을 막는 판정(canRespondForm)으로 본다(#1362).
 *
 * 활동은 ① 이름 없이 가리키면 지금 연 화면의 활동(또는 「방금 만든」 활동, activityTarget.js) ② id ③ 이름으로 고른다.
 * 비공개(초안) 활동은 응답을 받지 않으므로 「찾지 못함」이 아니라 「비공개라 낼 수 없음」을 까닭으로 준다
 * (재현에서 사용자가 「비공개라 제출할 수 없으면 그 이유를 정확히 알려 줘」라고 물었다).
 * 범위: 이 학교의 보드 활동 가운데 내가 응답하는 사람인 것. 구성원이 아닌 활동은 이름도 알리지 않는다.
 */

import { AltForm, AltSheetRow, Board } from "../../../models/index.js";
import { canRespondForm } from "../../../services/altForms.js";
import { boardAccess } from "../../../services/boardAccess.js";
import { boardViewer } from "../../../services/boardViewer.js";
import { isExamForm } from "../../../services/quizExamRules.js";
import { sentence } from "../../../messages/sentences.js";
import { zoneOf } from "../../core/time.js";
import { isAiForbidden } from "../../../utils/formAiUse.js";
import { isWeekdayScheduleEnabled } from "../../../services/weekdaySchedule.js";
import { spentRows } from "../../../services/sheetRowDraft.js";
import { submittedSheetRowFilter } from "../../../utils/sheetRowQuery.js";
import { loadWorkflowCandidateMaps } from "../../../services/workflowCandidates.js";
import { isPointingTarget, pointedActivity } from "./activityTarget.js";
import { quotedNames } from "../../core/quotedName.js";

const ID_RE = /^[a-f0-9]{24}$/i;
const NOT_MEMBER = "이 양식의 멤버가 아닙니다.";
const AI_OFF = "선생님이 이 활동의 AI 사용을 「불허」로 정해 Alter가 응답을 쓰거나 낼 수 없습니다. 답을 대신 써 주지 말고, 활동의 응답 화면에서 직접 써서 내야 한다고 알리세요.";
const NAME_SCAN = 300;
const PEOPLE_TYPES = new Set(["approval", "circulation", "userSelect"]);
const NO_PEOPLE = { approval: [], circulation: [] };
const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text ?? "").replace(/[\s「」『』"']/g, "").toLowerCase();

const repo = (ctx) => ({
  formById: ctx.deps?.respondFormById || ((id) => AltForm(ctx.academyId).findById(id).lean()),
  schoolForms: ctx.deps?.respondSchoolForms ||
    ((schoolId) =>
      AltForm(ctx.academyId)
        .find({ school: schoolId, isActive: true, kind: { $ne: "app" } })
        .select("_id title board")
        .sort({ updatedAt: -1 })
        .limit(NAME_SCAN)
        .lean()),
  board: ctx.deps?.respondBoard || ((id) => Board(ctx.academyId).findById(id).lean()),
  // 보드 판정(학기 확인·그 학기 역할). 앱의 응답 저장과 같은 판정이다(services/boardAccess.js).
  viewer: ctx.deps?.respondRole || ((board) => boardAccess(ctx.academyId, board, ctx.user)),
  myRows: ctx.deps?.respondMyRows ||
    ((formId) =>
      AltSheetRow(ctx.academyId)
        .find({ form: formId, _respondent: ctx.user._id, ...submittedSheetRowFilter() })
        .select("data")
        .lean()),
});

/** 화면에서는 낼 수 있어도 Alter로는 낼 수 없는 활동이면 그 판정. 아니면 null. */
const closedToAlter = (form, viewer) => {
  if (isExamForm(form)) return { allowed: false, ...sentence("examUseScreen") }; // 시험은 본인이 시험 화면에서 푼다
  // 활동 챗봇(services/formAiChat.js)과 같은 기준: 「AI 불허」는 학생에게만 닫힌다
  if (boardViewer(viewer).role === "student" && isAiForbidden(form)) return { allowed: false, message: AI_OFF };
  return null;
};

/** 활동 하나와 그 보드, 내 응답 판정. 구성원이 아니면 null. */
const withCheck = async (ctx, form) => {
  if (!form || form.isActive === false || form.kind === "app") return null;
  const db = repo(ctx);
  const board = await db.board(idText(form.board));
  if (!board || board.isActive === false) return null;
  const viewer = await db.viewer(board).catch(() => null);
  const now = ctx.now instanceof Date ? ctx.now : new Date();
  const allowed = canRespondForm(form, board, ctx.user, now, viewer, zoneOf(ctx));
  const check = (allowed.allowed && closedToAlter(form, viewer)) || allowed;
  if (!check.allowed && check.message === NOT_MEMBER) return null;
  return { form, board, check };
};

/**
 * 턴 앞에 코드가 낼 양식을 다 보고 맞는 것이 없다고 정한 기안(findMyForm.tool.js). 모델이 학생용 「교외 체험학습 신청」을 스스로 찾아
 * 「어느 반 양식에 낼까요?」만 묻고 끝냈다(2026-12-29 teacher tc-draft-fieldtrip 세 번). 사용자가 그 활동 이름을 말했으면 그대로 낸다.
 */
export const NO_FORM =
  "낼 수 있는 양식을 코드가 모두 확인했고 이 기안에 맞는 결재 양식이 없습니다. 다른 양식의 이름을 들거나 어느 양식에 낼지 묻지 말고, submit_form_response 대신 write_document로 기안 문서를 지금 끝까지 쓰세요. 날짜·목적처럼 꼭 필요한 내용을 거의 주지 않았을 때만 한 번에 물으세요. 맞는 결재 양식이 없다는 것은 답 끝에 한 줄로만 알리세요.";
const saysName = (ctx, name) => squash(ctx.userMessage ?? ctx.message).includes(name);

/**
 * @returns {Promise<{ error?: string, hit?: { form, board, check }, note?: string }>}
 */
export const pickRespondForm = async (ctx, activity) => {
  const db = repo(ctx);
  // 턴 앞에 코드가 찾아 둔 낼 양식(filingSeed.js). 이름 없이 부르거나, 기안 제목을 활동 이름으로 적어 못 찾으면 그 양식이다.
  const seeded = String(ctx.turnFacts?.filingForm || "");
  const pointed = seeded && isPointingTarget(activity) ? { text: seeded } : await pointedActivity(ctx, activity);
  const text = String(pointed.text || "").trim();
  if (!text) return { error: "어느 활동에 응답을 낼지 정하지 못했습니다. 활동 이름을 사용자에게 물으세요." };
  if (ID_RE.test(text)) {
    const hit = await withCheck(ctx, await db.formById(text));
    if (hit && ctx.turnFacts?.noFilingForm && !pointed.note && !saysName(ctx, squash(hit.form.title))) return { error: NO_FORM };
    if (!hit) return { error: "그 활동을 찾지 못했거나 내가 응답하는 사람이 아닌 활동입니다." };
    return { hit, note: pointed.note || "" };
  }
  const schoolId = ctx.school?._id || ctx.schoolId;
  if (!schoolId) return { error: "학교를 정하지 못했습니다." };
  const want = squash(text);
  if (ctx.turnFacts?.noFilingForm && !saysName(ctx, want)) return { error: NO_FORM };
  const named = (await db.schoolForms(schoolId)).filter((form) => squash(form.title).includes(want));
  const exact = named.filter((form) => squash(form.title) === want);
  const pool = (exact.length ? exact : named).slice(0, 8);
  const hits = [];
  for (const one of pool) {
    const hit = await withCheck(ctx, await db.formById(idText(one)));
    if (hit) hits.push(hit);
  }
  const called = quotedNames(ctx.userMessage ?? ctx.message ?? "").some((name) => squash(name) === want);
  if (!hits.length && seeded && !called) {
    const hit = await withCheck(ctx, await db.formById(seeded));
    if (hit) return { hit, note: "찾아 둔 낼 양식입니다." };
  }
  if (!hits.length) return { error: `「${text.slice(0, 40)}」 활동 가운데 내가 응답하는 활동을 찾지 못했습니다.` };
  if (hits.length > 1) {
    const names = hits.slice(0, 5).map((hit) => `「${hit.board.name}/${hit.form.title}」${hit.form.isDraft ? "(비공개)" : ""}`);
    return { error: `맞는 활동이 ${hits.length}개입니다: ${names.join(", ")}. 어느 것인지 사용자에게 물으세요.` };
  }
  return { hit: hits[0], note: "" };
};

/** 이미 낸 응답과 다시 내기 설정. */
export const priorResponse = async (ctx, form) => {
  if (form.settings?.allowMultipleResponses) return { kind: "more" };
  const rows = spentRows(form, await repo(ctx).myRows(idText(form)));
  if (!rows.length) return { kind: "first" };
  return form.settings?.allowResubmit ? { kind: "replace" } : { kind: "done" };
};

/** 결재·회람 후보(화면과 서버 제출이 쓰는 같은 후보). */
export const respondCandidates = async (ctx, { form, board }) => {
  if (ctx.deps?.respondCandidates) return ctx.deps.respondCandidates(form, board);
  if (!(form.fields || []).some((field) => PEOPLE_TYPES.has(field.type))) return NO_PEOPLE;
  const maps = await loadWorkflowCandidateMaps(ctx.academyId, form, board);
  return { approval: [...maps.approvalCandidates.values()], circulation: [...maps.circulationCandidates.values()] };
};

/** 이 활동에 지난번 낸 내 응답의 결재선. 없으면 null. */
export const lastApprovalLine = async (ctx, form) => {
  const field = (form.fields || []).find((one) => one.type === "approval");
  if (!field) return null;
  const load = ctx.deps?.respondLastRow ||
    ((formId) =>
      AltSheetRow(ctx.academyId)
        .findOne({ form: formId, _respondent: ctx.user._id, ...submittedSheetRowFilter() })
        .sort({ createdAt: -1 })
        .select("data")
        .lean());
  const row = await load(idText(form));
  const steps = row?.data?.[idText(field)]?.steps;
  return Array.isArray(steps) ? steps.filter((step) => step?.approver?.userId) : null;
};

export const isWeekdayForm = (form) => isWeekdayScheduleEnabled(form);
/** 비공개 등 낼 수 없을 때의 까닭 글(사용자에게 정확히 말할 것). */
export const closedReason = (check) => {
  if (check.message === "비공개 양식입니다.") {
    return "이 활동이 아직 비공개(게시 전)라 응답을 받지 않습니다. 비공개 활동에는 활동을 만든 사람도 응답을 낼 수 없습니다(권한 문제가 아님). 공개(게시)로 바꾸면 낼 수 있습니다.";
  }
  if (check.message === AI_OFF) return AI_OFF;
  return `지금은 이 활동에 응답을 낼 수 없습니다: ${check.message}`;
};
