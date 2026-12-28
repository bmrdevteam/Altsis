/**
 * 퀴즈의 「시험」 규칙. 시간 셈과 설정 정리만 한다(DB를 읽지 않는다). 응시를 저장하는 일은 services/quizExam.js.
 *
 * 끝나는 시각은 저장하지 않고 언제나 (활동 설정, 응시)로 셈한다. 시험 중에 교사가 시간을 고치거나 더 주면 바로 맞는다.
 */
import { sentence } from "../messages/sentences.js";

export const EXAM_MAX_MINUTES = 600;
/** 시간이 끝난 순간에 보낸 답이 오는 데 걸리는 틈 */
export const EXAM_GRACE_MS = 10 * 1000;
export const EXAM_EXTRA_MAX = 300;
const MINUTE = 60 * 1000;

/** 시험은 한 번에 풀고 내는 활동이라, 차례를 기다리거나 자리를 잡는 문항과 함께 쓰지 않는다. */
const NOT_IN_EXAM = new Set(["approval", "circulation", "counter", "aiChat"]);

export const examOf = (form) => {
  const settings = form?.settings;
  const exam = settings?.quizMode ? settings.quizSettings?.exam : null;
  return exam?.enabled ? exam : null;
};
export const isExamForm = (form) => Boolean(examOf(form));

const wholeMinutes = (value, max) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};

/**
 * 저장하기 전에 시험 설정을 맞춘다: 시간은 정수 분, 시험이면 한 번만 내고 남의 응답은 보지 않는다.
 * @returns {null | { message: string, code: string }} 함께 쓸 수 없는 문항이 있으면 그 까닭
 */
export const settleExamSettings = (settings, fields) => {
  if (!settings?.quizMode || !settings.quizSettings?.exam?.enabled) return null;
  const { exam } = settings.quizSettings;
  exam.minutes = wholeMinutes(exam.minutes, EXAM_MAX_MINUTES);
  Object.assign(settings, { allowResubmit: false, allowMultipleResponses: false, shareResponses: false, directInputMode: false, weekdaySchedule: undefined });
  const clash = (fields || []).some((field) => NOT_IN_EXAM.has(field.type) || field.duplicateCheck?.enabled);
  return clash ? sentence("examFieldClash") : null;
};

/**
 * 이 응시가 끝나는 순간. 시간 제한도 마감도 없으면 null.
 * 더 준 시간은 마감에도 더한다(마감 때문에 더 준 시간이 사라지지 않게).
 */
export const examEndsAt = (form, attempt) => {
  if (!attempt?.startedAt) return null;
  const extra = wholeMinutes(attempt.extraMinutes, EXAM_EXTRA_MAX) * MINUTE;
  const minutes = wholeMinutes(examOf(form)?.minutes, EXAM_MAX_MINUTES);
  const ends = [];
  if (minutes) ends.push(new Date(attempt.startedAt).getTime() + minutes * MINUTE + extra);
  if (form.settings?.closeAt) ends.push(new Date(form.settings.closeAt).getTime() + extra);
  return ends.length ? new Date(Math.min(...ends)) : null;
};

/** 답을 더 받지 않는가(끝난 뒤 틈까지 지났는가) */
export const examTimeOver = (form, attempt, now = new Date(), grace = EXAM_GRACE_MS) => {
  const end = examEndsAt(form, attempt);
  return Boolean(end) && now.getTime() > end.getTime() + grace;
};

const LEAVE_MIN_MS = 1000;
const LEAVE_MAX = 200;

/** 화면을 벗어난 기록. away면 새 줄을 열고, 돌아오면 닫는다. 1초가 안 되는 것은 남기지 않는다. */
export const nextLeaves = (leaves, away, now = new Date()) => {
  const list = [...(leaves || [])];
  const last = list[list.length - 1];
  const open = last && !last.backAt;
  if (away) return open || list.length >= LEAVE_MAX ? list : [...list, { at: now }];
  if (!open) return list;
  if (now.getTime() - new Date(last.at).getTime() < LEAVE_MIN_MS) return list.slice(0, -1);
  list[list.length - 1] = { at: last.at, backAt: now };
  return list;
};

/** 화면에 보일 벗어남: 언제, 몇 초. 돌아오지 않은 채 끝났으면 낸 때까지로 센다. */
export const leaveReport = (attempt, now = new Date()) =>
  (attempt?.leaves || []).map((one) => ({
    at: one.at,
    seconds: Math.max(0, Math.round((new Date(one.backAt || attempt.submittedAt || now).getTime() - new Date(one.at).getTime()) / 1000)),
  }));
