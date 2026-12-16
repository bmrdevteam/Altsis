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
import { getUserRoleInSeason } from "../../../services/boards.js";
import { isWeekdayScheduleEnabled } from "../../../services/weekdaySchedule.js";
import { isSeasonScopedBoard } from "../../../utils/boardSeasonScope.js";
import { submittedSheetRowFilter } from "../../../utils/sheetRowQuery.js";
import { pointedActivity } from "./activityTarget.js";

const ID_RE = /^[a-f0-9]{24}$/i;
const NOT_MEMBER = "이 양식의 멤버가 아닙니다.";
const NAME_SCAN = 300;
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
  role: ctx.deps?.respondRole ||
    ((board) => getUserRoleInSeason(ctx.academyId, board.schoolId, ctx.user, isSeasonScopedBoard(board) ? board.season : null)),
  myRows: ctx.deps?.respondMyRows ||
    ((formId) =>
      AltSheetRow(ctx.academyId)
        .find({ form: formId, _respondent: ctx.user._id, ...submittedSheetRowFilter() })
        .select("_id")
        .lean()),
});

/** 활동 하나와 그 보드, 내 응답 판정. 구성원이 아니면 null. */
const withCheck = async (ctx, form) => {
  if (!form || form.isActive === false || form.kind === "app") return null;
  const db = repo(ctx);
  const board = await db.board(idText(form.board));
  if (!board || board.isActive === false) return null;
  const role = await db.role(board).catch(() => null);
  const now = ctx.now instanceof Date ? ctx.now : new Date();
  const check = canRespondForm(form, board, ctx.user, now, role);
  if (!check.allowed && check.message === NOT_MEMBER) return null;
  return { form, board, check };
};

/**
 * @returns {Promise<{ error?: string, hit?: { form, board, check }, note?: string }>}
 */
export const pickRespondForm = async (ctx, activity) => {
  const db = repo(ctx);
  const pointed = await pointedActivity(ctx, activity);
  const text = String(pointed.text || "").trim();
  if (!text) return { error: "어느 활동에 응답을 낼지 정하지 못했습니다. 활동 이름을 사용자에게 물으세요." };
  if (ID_RE.test(text)) {
    const hit = await withCheck(ctx, await db.formById(text));
    if (!hit) return { error: "그 활동을 찾지 못했거나 내가 응답하는 사람이 아닌 활동입니다." };
    return { hit, note: pointed.note || "" };
  }
  const schoolId = ctx.school?._id || ctx.schoolId;
  if (!schoolId) return { error: "학교를 정하지 못했습니다." };
  const want = squash(text);
  const named = (await db.schoolForms(schoolId)).filter((form) => squash(form.title).includes(want));
  const exact = named.filter((form) => squash(form.title) === want);
  const pool = (exact.length ? exact : named).slice(0, 8);
  const hits = [];
  for (const one of pool) {
    const hit = await withCheck(ctx, await db.formById(idText(one)));
    if (hit) hits.push(hit);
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
  const rows = await repo(ctx).myRows(idText(form));
  if (!rows.length) return { kind: "first" };
  return form.settings?.allowResubmit ? { kind: "replace" } : { kind: "done" };
};

export const isWeekdayForm = (form) => isWeekdayScheduleEnabled(form);

/** 비공개 등 낼 수 없을 때의 까닭 글(사용자에게 정확히 말할 것). */
export const closedReason = (check) => {
  if (check.message === "비공개 양식입니다.") {
    return "이 활동이 아직 비공개(게시 전)라 응답을 받지 않습니다. 비공개 활동에는 활동을 만든 사람도 응답을 낼 수 없습니다. 활동을 공개(게시)로 바꾸면(change_setting activity.visibility, 확인 카드) 낼 수 있습니다.";
  }
  return `지금은 이 활동에 응답을 낼 수 없습니다: ${check.message}`;
};
