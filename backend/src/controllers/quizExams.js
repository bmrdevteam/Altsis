/**
 * QuizExamAPI namespace
 * @namespace APIs.QuizExamAPI
 * @description 퀴즈의 시험 응시와 주관식 직접 채점. 규칙은 services/quizExam.js, services/quizGrade.js
 */
import { AltSheetRow, User } from "../models/index.js";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { bodyOf, fail } from "../messages/sentences.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import { canViewAllRows, conditionClock, filterSheetRowDataForViewer, getFormViewerRole, isFormMember } from "../services/altForms.js";
import { boardAccess } from "../services/boardAccess.js";
import { loadLiveFormBoard } from "../services/liveFormBoard.js";
import { finishExam, giveExtraTime, listAttempts, loadMyExam, recordLeave, saveExamAnswers, startExam } from "../services/quizExam.js";
import { gradeQuizRow, quizCells, quizHandGraded } from "../services/quizGrade.js";
import { formForViewer } from "../services/quizReveal.js";
import { sanitizeSpecialAnswers } from "../utils/formSpecialAnswer.js";
import { isDraftSheetRow } from "../utils/sheetRowQuery.js";

const plainData = (data) => (data instanceof Map ? Object.fromEntries(data) : { ...(data || {}) });
const isAnswerMap = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** 양식·보드·보는 사람을 읽고 handler를 부른다. handler가 { error }를 주면 그대로 거절한다. */
const withForm = (handler) => async (req, res) => {
  try {
    const { academyId } = req.user;
    const { form, board, error } = await loadLiveFormBoard(academyId, req.params.form);
    if (error) return res.status(error.status).send(bodyOf(error));
    const viewer = await boardAccess(academyId, board, req.user);
    const result = await handler({ academyId, form, board, viewer, user: req.user, zone: await requestTimeZone(req) }, req);
    if (result.error) return res.status(result.error.status).send(bodyOf(result.error));
    return res.status(200).send(result);
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

const staffOnly = (handler) =>
  withForm(async (ctx, req) => {
    if (!canViewAllRows(ctx.form, ctx.board, ctx.user, ctx.viewer)) return { error: { status: 403, message: PERMISSION_DENIED } };
    return handler(ctx, req);
  });

/** 내 응답은 점수 공개 설정에 맞춰, 활동은 시작한 뒤에만 문항을 담아 보낸다. */
const shown = ({ form, board, user, viewer }, { attempt, row, state }) => {
  const canSeeFull = canViewAllRows(form, board, user, viewer);
  const submitted = Boolean(row) && !row.isDraft;
  return {
    ...(state ? { exam: state } : {}),
    form: formForViewer(form, { canSeeFull, submitted, examOpen: submitted || Boolean(attempt?.startedAt) }),
    row: row ? { ...row, data: filterSheetRowDataForViewer(form, row.data, { role: getFormViewerRole(form, board, user, viewer) || "respondent", canSeeFull, submitted }) } : null,
  };
};

/** 답을 받는 길: 서명·파일 같은 특별한 답은 다른 응답과 같은 검사를 지난다. */
const withAnswers = (handler) =>
  withForm(async (ctx, req) => {
    const answers = req.body.data ?? {};
    if (!isAnswerMap(answers)) return { error: { status: 400, message: FIELD_INVALID("data") } };
    const invalid = sanitizeSpecialAnswers(ctx.form.fields, answers, ctx.academyId);
    if (invalid) return { error: { status: 400, ...invalid } };
    return handler({ ...ctx, answers }, req);
  });

export const findMine = withForm(async (ctx) => {
  const mine = await loadMyExam(ctx);
  if (mine.error) return mine;
  // 활동을 열 수 있는 사람(altForms.find와 같은 구성원)이거나 이미 푼 사람만
  if (!mine.row && !isFormMember(ctx.form, ctx.board, ctx.user, ctx.viewer)) return { error: { status: 403, message: PERMISSION_DENIED } };
  return shown(ctx, mine);
});

export const start = withForm(async (ctx) => {
  const mine = await startExam(ctx);
  return mine.error ? mine : shown(ctx, mine);
});

export const saveAnswers = withAnswers((ctx) => saveExamAnswers(ctx));

export const finish = withAnswers(async (ctx, req) => {
  const result = await finishExam({ ...ctx, timeUp: req.body.timeUp === true });
  return result.error ? result : shown(ctx, { row: result.row });
});

export const leave = withForm((ctx, req) => recordLeave({ ...ctx, away: req.body.away === true }));

export const findAttempts = staffOnly((ctx) => listAttempts(ctx));

export const addTime = staffOnly(async (ctx, req) => {
  const minutes = Number(req.body.minutes);
  if (!Number.isInteger(minutes) || minutes === 0) return { error: { status: 400, message: FIELD_INVALID("minutes") } };
  if (typeof req.body.userId !== "string") return { error: { status: 400, message: FIELD_INVALID("userId") } };
  const person = await User(ctx.academyId).findOne({ userId: req.body.userId }).select("userId userName").lean();
  if (!person) return { error: { status: 404, message: __NOT_FOUND("user") } };
  return giveExtraTime({ ...ctx, person, minutes });
});

/** 주관식 직접 채점: { scores: { 문항 id: 점수 | null(지움) } } */
export const gradeByHand = staffOnly(async ({ academyId, form }, req) => {
  if (!form.settings?.quizMode) return { error: { status: 400, message: FIELD_INVALID("form") } };
  const { scores } = req.body;
  if (!isAnswerMap(scores)) return { error: { status: 400, message: FIELD_INVALID("scores") } };
  const row = await AltSheetRow(academyId).findOne({ _id: req.params.row, form: form._id, isActive: true });
  if (!row || isDraftSheetRow(row)) return { error: { status: 404, message: __NOT_FOUND("row") } };

  const data = plainData(row.data);
  const manual = { ...(data._quiz_manual || {}) };
  for (const field of form.fields) {
    const id = String(field._id);
    if (!(id in scores)) continue;
    const score = scores[id];
    if (score === null) delete manual[id];
    else if (!quizHandGraded(field) || typeof score !== "number" || !(score >= 0 && score <= Number(field.points))) return { error: { status: 400, message: FIELD_INVALID("scores") } };
    else manual[id] = score;
  }
  const clock = { ...(await conditionClock(academyId, form)), ...(row._submittedAt ? { now: row._submittedAt } : {}) };
  const cells = { _quiz_manual: manual, ...quizCells(gradeQuizRow(form, { ...data, _quiz_manual: manual }, clock)) };
  for (const [key, value] of Object.entries(cells)) row.data.set(key, value);
  row._updatedAt = new Date();
  row.markModified("data");
  await row.save();
  return { row };
});
