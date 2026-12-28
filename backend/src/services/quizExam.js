/**
 * 시험(퀴즈) 응시: 시작, 답 저장, 화면 벗어남, 제출, 시간이 끝난 응시 정리.
 *
 * - 시각은 모두 서버 것이다. 화면의 시계는 보여 주기만 한다.
 * - 답은 AltSheetRow의 초안에 쌓이고, 내면 그 행이 응답이 된다(기록·채점·내보내기가 다른 응답과 같은 길).
 * - 창을 닫은 채 시간이 끝난 사람은 저장된 답으로 낸다. 따로 도는 일은 두지 않고, 그 활동을 누가 읽을 때
 *   settleExpiredAttempts가 먼저 정리한다(기록·제출 현황·활동 목록·시험 화면). 낸 시각은 시간이 끝난 순간으로 적는다.
 */
import { AltSheetRow, QuizAttempt } from "../models/index.js";
import { emitDomainEvent } from "../events/domainEvents.js";
import { sentence } from "../messages/sentences.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";
import { canRespondForm, conditionClock } from "./altForms.js";
import { answerError, respondentFieldsOf, visibleAnswers } from "./responseAnswers.js";
import { gradeQuizRow, quizCells } from "./quizGrade.js";
import { examEndsAt, examOf, examTimeOver, EXAM_EXTRA_MAX, isExamForm, leaveReport, nextLeaves } from "./quizExamRules.js";

/** 화면의 시계가 서버보다 조금 빨라 먼저 도착한 「시간 끝」을 받아 주는 틈 */
const EARLY_FINISH_MS = 5 * 1000;

const refuse = (status, kind, params) => ({ error: { status, ...sentence(kind, params) } });
const plainData = (data) => (data instanceof Map ? Object.fromEntries(data) : data || {});
const dataPaths = (cells) => Object.fromEntries(Object.entries(cells).map(([key, value]) => [`data.${key}`, value]));

const examModels = (academyId) => ({ Attempts: QuizAttempt(academyId), Rows: AltSheetRow(academyId) });

const attemptOf = (db, form, userId) => db.Attempts.findOne({ form: form._id, user: userId }).lean();

/**
 * 초안을 응답으로 올리고 채점한다. 먼저 올린 쪽만 채점하므로 두 곳에서 함께 불러도 한 번만 낸다.
 * @returns {Promise<object|null>} 낸 행. 행이 지워졌으면 null
 */
const submitAttempt = async ({ academyId, db, form, attempt, at, by }) => {
  const claimed = await db.Rows.findOneAndUpdate(
    { _id: attempt.row, isDraft: true },
    { $set: { isDraft: false, _submittedAt: at, _updatedAt: at } },
    { new: true }
  ).lean();
  let row = claimed;
  if (claimed) {
    const clock = { ...(await conditionClock(academyId, form)), now: at };
    const cells = quizCells(gradeQuizRow(form, plainData(claimed.data), clock));
    row = await db.Rows.findOneAndUpdate({ _id: claimed._id }, { $set: dataPaths(cells) }, { new: true }).lean();
  }
  await db.Attempts.updateOne({ _id: attempt._id, submittedAt: null }, { $set: { submittedAt: at, submittedBy: by } });
  if (claimed) {
    emitDomainEvent("form_submitted", {
      academyId,
      entityType: "altSheetRow",
      entityId: String(claimed._id),
      actorUserId: String(attempt.user),
      formName: form.title,
      kind: "submission",
      title: form.title,
      boardId: String(form.board || ""),
      formId: String(form._id),
    });
  }
  return row || db.Rows.findById(attempt.row).lean();
};

/** 시간이 끝난 응시를 저장된 답으로 낸다. 시험이 아니거나 푸는 사람이 없으면 하는 일이 없다. */
export const settleExpiredAttempts = async (academyId, form, now = new Date(), given) => {
  if (!isExamForm(form)) return 0;
  const db = given || examModels(academyId);
  const open = await db.Attempts.find({ form: form._id, startedAt: { $ne: null }, submittedAt: null }).lean();
  const over = open.filter((attempt) => examTimeOver(form, attempt, now));
  for (const attempt of over) await submitAttempt({ academyId, db, form, attempt, at: examEndsAt(form, attempt), by: "time" });
  return over.length;
};

/** 이 사람이 시작한 시험인가. 시작하기 전에는 문항을 보내지 않는다(quizReveal.formForViewer). */
export const hasStartedExam = async (academyId, userId, form, given) => {
  if (!isExamForm(form)) return true;
  const db = given || examModels(academyId);
  return Boolean(await db.Attempts.exists({ form: form._id, user: userId, startedAt: { $ne: null } }));
};

const questionCount = (form) => respondentFieldsOf(form).length;

/** 화면이 쓰는 시험 상태. stage: ready(시작 전) | active(푸는 중) | done(냄) | none(지금은 풀 수 없음) */
const stateOf = (form, attempt, row, { now, canStart }) => {
  const exam = examOf(form);
  const stage = attempt?.submittedAt || (row && !row.isDraft) ? "done" : attempt?.startedAt ? "active" : canStart ? "ready" : "none";
  return {
    stage,
    now,
    endsAt: examEndsAt(form, attempt),
    minutes: exam.minutes ? exam.minutes + (attempt?.extraMinutes || 0) : 0,
    questionCount: questionCount(form),
    seed: attempt?.seed || 0,
    submittedBy: attempt?.submittedBy,
  };
};

const mySubmittedRow = (db, form, user) => db.Rows.findOne({ form: form._id, _respondent: user._id, ...submittedSheetRowFilter() }).lean();

/** 내 시험 상태. 시간이 끝났으면 먼저 낸다. */
export const loadMyExam = async ({ academyId, form, board, user, viewer, zone, now = new Date(), db = examModels(academyId) }) => {
  if (!isExamForm(form)) return refuse(400, "examOnly");
  let attempt = await attemptOf(db, form, user._id);
  let row = attempt?.row ? await db.Rows.findById(attempt.row).lean() : await mySubmittedRow(db, form, user);
  if (attempt?.startedAt && !attempt.submittedAt && examTimeOver(form, attempt, now)) {
    row = await submitAttempt({ academyId, db, form, attempt, at: examEndsAt(form, attempt), by: "time" });
    attempt = await attemptOf(db, form, user._id);
  }
  const canStart = canRespondForm(form, board, user, now, viewer, zone).allowed;
  return { attempt, row, state: stateOf(form, attempt, row, { now, canStart }) };
};

/** 답이 담길 초안. 시험으로 바꾸기 전에 저장해 둔 초안이 있으면 그것을 쓴다. */
const ensureDraftRow = async (db, form, attempt, user, now) => {
  if (attempt.row) return attempt;
  const mine = { form: form._id, _respondent: user._id, isActive: true, isDraft: true };
  const row =
    (await db.Rows.findOne(mine).lean()) ||
    (await db.Rows.create({ ...mine, sheet: form.sheet, board: form.board, _respondentId: user.userId, _respondentName: user.userName, data: {}, _updatedAt: now }));
  return db.Attempts.findOneAndUpdate({ _id: attempt._id }, { $set: { row: row._id } }, { new: true }).lean();
};

/** 시험을 시작한다. 이미 시작했으면 그 응시를 이어 간다(시작 시각은 그대로). */
export const startExam = async (args) => {
  const { academyId, form, board, user, viewer, zone, now = new Date(), db = examModels(academyId) } = args;
  const mine = await loadMyExam({ ...args, now, db });
  if (mine.error || mine.state.stage === "done") return mine;
  if (mine.state.stage !== "active") {
    const check = canRespondForm(form, board, user, now, viewer, zone);
    if (!check.allowed) return { error: { status: 403, message: check.message, code: check.code } };
    const who = { userId: user.userId, userName: user.userName };
    try {
      await db.Attempts.updateOne(
        { form: form._id, user: user._id, startedAt: null },
        { $set: { startedAt: now, seed: 1 + Math.floor(Math.random() * 2147483000), ...who } },
        { upsert: true }
      );
    } catch (err) {
      if (err.code !== 11000) throw err; // 두 기기에서 함께 눌렀다: 먼저 시작한 응시를 쓴다
    }
  }
  const attempt = await ensureDraftRow(db, form, await attemptOf(db, form, user._id), user, now);
  const row = await db.Rows.findById(attempt.row).lean();
  return { attempt, row, state: stateOf(form, attempt, row, { now, canStart: true }) };
};

/** 푸는 중인 응시. 시간이 끝났거나 이미 냈으면 error */
const openAttempt = async ({ academyId, form, user, now, db }) => {
  if (!isExamForm(form)) return refuse(400, "examOnly");
  const attempt = await attemptOf(db, form, user._id);
  if (!attempt?.startedAt) return refuse(409, "examNotStarted");
  if (attempt.submittedAt) return refuse(409, "alreadyResponded");
  if (examTimeOver(form, attempt, now)) {
    await submitAttempt({ academyId, db, form, attempt, at: examEndsAt(form, attempt), by: "time" });
    return refuse(409, "examTimeOver");
  }
  return { attempt };
};

/** 보낸 답을 초안에 얹는다. 내고 난 뒤에 늦게 온 저장은 아무것도 바꾸지 않는다. */
const writeAnswers = async ({ academyId, form, attempt, answers, now, db }) => {
  const before = await db.Rows.findById(attempt.row).lean();
  const clock = await conditionClock(academyId, form, now);
  const data = visibleAnswers(respondentFieldsOf(form), { ...plainData(before?.data), ...answers }, clock);
  await db.Rows.updateOne({ _id: attempt.row, isDraft: true }, { $set: { ...dataPaths(data), _updatedAt: now } });
  return { data, clock };
};

export const saveExamAnswers = async ({ academyId, form, user, answers, now = new Date(), db = examModels(academyId) }) => {
  const open = await openAttempt({ academyId, form, user, now, db });
  if (open.error) return open;
  await writeAnswers({ academyId, form, attempt: open.attempt, answers, now, db });
  return { savedAt: now };
};

/** 낸다. 시간이 끝나서 내는 것이면 빈 필수 문항이 있어도 받는다. */
export const finishExam = async ({ academyId, form, user, answers, timeUp = false, now = new Date(), db = examModels(academyId) }) => {
  const open = await openAttempt({ academyId, form, user, now, db });
  if (open.error) return open;
  const { attempt } = open;
  const { data, clock } = await writeAnswers({ academyId, form, attempt, answers, now, db });
  const end = examEndsAt(form, attempt);
  const byTime = Boolean(end) && now.getTime() >= end.getTime() - (timeUp ? EARLY_FINISH_MS : 0);
  if (!byTime) {
    const error = await answerError(form, data, { answers: data, academyId, user, rowId: attempt.row, clock });
    if (error) return { error: { status: 400, ...error } };
  }
  const at = end && end < now ? end : now;
  return { row: await submitAttempt({ academyId, db, form, attempt, at, by: byTime ? "time" : "person" }) };
};

/** 화면을 벗어났거나 돌아온 것을 적는다. */
export const recordLeave = async ({ academyId, form, user, away, now = new Date(), db = examModels(academyId) }) => {
  if (!examOf(form)?.logLeave) return {};
  const attempt = await attemptOf(db, form, user._id);
  if (!attempt?.startedAt || attempt.submittedAt) return {};
  const leaves = nextLeaves(attempt.leaves, away, now);
  await db.Attempts.updateOne({ _id: attempt._id }, { $set: { leaves } });
  return {};
};

/** 교사가 보는 응시 목록 */
export const listAttempts = async ({ academyId, form, now = new Date(), db = examModels(academyId) }) => {
  if (!isExamForm(form)) return refuse(400, "examOnly");
  await settleExpiredAttempts(academyId, form, now, db);
  const attempts = await db.Attempts.find({ form: form._id }).lean();
  return {
    now,
    attempts: attempts.map((attempt) => ({
      userId: attempt.userId,
      userName: attempt.userName,
      startedAt: attempt.startedAt,
      endsAt: examEndsAt(form, attempt),
      submittedAt: attempt.submittedAt,
      submittedBy: attempt.submittedBy,
      extraMinutes: attempt.extraMinutes || 0,
      leaves: leaveReport(attempt, now),
    })),
  };
};

/** 한 사람에게 시간을 더 준다. 시작하기 전에도 줄 수 있다. */
export const giveExtraTime = async ({ academyId, form, person, minutes, now = new Date(), db = examModels(academyId) }) => {
  if (!isExamForm(form)) return refuse(400, "examOnly");
  await settleExpiredAttempts(academyId, form, now, db);
  const before = await attemptOf(db, form, person._id);
  if (before?.submittedAt) return refuse(409, "alreadyResponded");
  const extraMinutes = Math.min(EXAM_EXTRA_MAX, Math.max(0, (before?.extraMinutes || 0) + minutes));
  await db.Attempts.updateOne(
    { form: form._id, user: person._id },
    { $set: { extraMinutes, userId: person.userId, userName: person.userName } },
    { upsert: true }
  );
  return { extraMinutes };
};

/** 교사가 응답을 지우면 그 사람은 처음부터 다시 볼 수 있다. */
export const forgetAttempt = (academyId, form, userId) =>
  isExamForm(form) && userId ? examModels(academyId).Attempts.deleteOne({ form: form._id, user: userId }) : null;
