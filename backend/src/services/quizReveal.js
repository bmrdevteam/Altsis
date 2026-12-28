/**
 * 퀴즈의 점수·정답을 응답자에게 언제 보내는지 한 곳에서 정한다.
 * 응답(services/altForms.js filterSheetRowDataForViewer)과 활동(formForViewer)이 같은 규칙을 쓴다.
 *
 * - 제출 즉시: 낸 사람에게
 * - 채점 후: 낸 사람에게, 직접 채점할 주관식이 남지 않으면(점수만)
 * - 마감 후: 마감이 지나면
 * - 비공개(또는 퀴즈가 아닌 활동): 보내지 않는다
 * 응답을 모두 보는 사람(services/altForms.js canViewAllRows: 작성자·보드 관리자·편집자)에게는 거르지 않는다. 그 판정은 부르는 쪽이 한다.
 */
import { AltSheetRow } from "../models/index.js";
import { isExamForm } from "./quizExamRules.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";

const idText = (value) => String(value?._id ?? value ?? "");

/**
 * @param {object} form
 * @param {{ submitted?: boolean, graded?: boolean, now?: Date }} viewer
 *   submitted: 이 활동에 낸 응답이 있는지(응답할 사람이 아닌 결재자·회람자는 true). graded: 그 응답의 채점이 끝났는지
 * @returns {{ score: boolean, answer: boolean }}
 */
export const quizReveal = (form, { submitted = false, graded = true, now = new Date() } = {}) => {
  const settings = form?.settings;
  if (!settings?.quizMode) return { score: false, answer: false };
  const closed = Boolean(settings.closeAt) && new Date(settings.closeAt) < now;
  const open = (when) => {
    if (when === "immediately") return submitted;
    if (when === "afterGrading") return submitted && graded;
    return when === "afterDeadline" && closed;
  };
  return { score: open(settings.quizSettings?.scoreReveal), answer: open(settings.quizSettings?.answerReveal) };
};

/**
 * 정답을 아직 볼 수 없는 사람에게 보낼 활동: 문항에서 정답만 뺀다.
 * 시험은 시작하기 전에 문항도 보내지 않는다. 목록·Alter처럼 시작했는지 모르는 곳은 examOpen을 주지 않는다.
 */
export const formForViewer = (form, { canSeeFull = false, submitted = false, examOpen = submitted, now } = {}) => {
  if (!canSeeFull && !examOpen && isExamForm(form)) return { ...(typeof form.toObject === "function" ? form.toObject() : form), fields: [] };
  if (canSeeFull || quizReveal(form, { submitted, now }).answer) return form;
  const plain = typeof form.toObject === "function" ? form.toObject() : form;
  return {
    ...plain,
    fields: (plain.fields || []).map((field) => {
      const { correctAnswer, ...rest } = field;
      return rest;
    }),
  };
};

/** 이 사람이 응답을 낸 활동의 id(초안·지운 응답은 뺀다). */
export const submittedFormIds = async (academyId, userId, formIds) => {
  if (!formIds.length) return new Set();
  const rows = await AltSheetRow(academyId)
    .find({ form: { $in: formIds }, _respondent: userId, ...submittedSheetRowFilter() })
    .select("form")
    .lean();
  return new Set(rows.map((row) => idText(row.form)));
};

/** 낸 뒤에 정답이 열리는 활동만 응답을 찾아본다(나머지는 낸 것과 상관없이 정해진다). */
export const hasSubmittedForReveal = async (academyId, userId, form) => {
  const { scoreReveal, answerReveal } = form?.settings?.quizSettings || {};
  if (!form?.settings?.quizMode || ![scoreReveal, answerReveal].some((when) => when === "immediately" || when === "afterGrading")) return false;
  return (await submittedFormIds(academyId, userId, [form._id])).size > 0;
};
