/**
 * 이미 있는 수강의 평가(Enrollment.evaluation) 저장은 모두 여기를 지난다.
 *
 * 평가는 모든 항목이 암호화된 한 덩어리라 DB가 한 항목만 바꿀 수 없다. 겹친 저장이 있으면 최신 평가를 다시 읽고
 * 바꿀 항목만 다시 얹는다(utils/changeDocument.js). 평가가 아닌 칸(메모·숨김·수업 정보)은 문서를 저장하지 말고
 * updateOne·updateMany로 그 칸만 바꾼다.
 */
import { Enrollment } from "../models/index.js";
import { changeDocument } from "../utils/changeDocument.js";
import { isEmptyValue } from "../utils/isEmptyValue.js";
import { hasSubject, loadEvaluationSiblings } from "./evaluationSiblings.js";

/** 503: 다른 평가 저장과 계속 겹쳐 저장하지 못함 */
export const EVALUATION_SAVE_BUSY = "EVALUATION_SAVE_BUSY";

/** 다른 저장과 계속 겹쳐 끝내 저장하지 못했다. */
export class EvaluationBusyError extends Error {
  constructor() {
    super(EVALUATION_SAVE_BUSY);
    this.name = "EvaluationBusyError";
  }
}

const hasKeys = (values) => Object.keys(values).length > 0;

const emptyOnly = (evaluation, values) =>
  Object.fromEntries(Object.entries(values).filter(([label]) => isEmptyValue(evaluation[label])));

/**
 * 수강 하나의 평가를 고쳐 저장한다. 겹치면 change를 다시 부르므로, change는 받은 평가만 보고 정해야 한다.
 * @param {string} academyId
 * @param {object} enrollment 이미 읽은 수강(첫 시도에 쓴다)
 * @param {(evaluation: object) => object} change 바꿀 항목({ 항목: 값 }). 비어 있으면 평가를 그대로 둔다
 * @param {{ fields?: object }} [options] fields: 평가와 함께 바꿀 다른 칸
 * @returns {Promise<object|null>} 저장한 수강. 그사이 지워졌으면 null
 */
export const changeEvaluation = (academyId, enrollment, change, { fields = {} } = {}) =>
  changeDocument({
    read: () => Enrollment(academyId).findById(enrollment._id),
    first: enrollment,
    apply: (doc) => {
      const evaluation = doc.evaluation ?? {};
      const values = change(evaluation);
      if (!hasKeys(values) && !hasKeys(fields)) return false;
      doc.set(fields);
      if (hasKeys(values)) doc.evaluation = { ...evaluation, ...values };
      return true;
    },
    busy: () => new EvaluationBusyError(),
  });

/**
 * 평가 항목을 저장하고, 평가를 함께 쓰는 수강(같은 학생·같은 교과목)에도 넣는다.
 * combineBy가 "term"인 항목은 같은 학기에만, 나머지는 같은 학년도 전체에 넣는다.
 * @param {{ academyId: string, enrollment: object, values: object, items: Array<{ label: string, combineBy?: string }>, onlyEmpty?: boolean }} args
 *   onlyEmpty: 저장하는 순간에 비어 있는 칸만 채운다(가져오기)
 * @returns {Promise<object|null>} 이 수강에 실제로 넣은 항목. 수강이 그사이 지워졌으면 null
 */
export const saveEvaluationValues = async ({ academyId, enrollment, values, items, onlyEmpty = false }) => {
  const pick = (wanted) => (evaluation) => (onlyEmpty ? emptyOnly(evaluation, wanted) : wanted);
  let written = {};
  const saved = await changeEvaluation(academyId, enrollment, (evaluation) => {
    written = pick(values)(evaluation);
    return written;
  });
  if (!saved) return null;
  if (!hasKeys(written)) return written;

  const termOnly = new Set(items.filter((item) => item.combineBy === "term").map((item) => item.label));
  const yearly = Object.fromEntries(Object.entries(written).filter(([label]) => !termOnly.has(label)));
  const { enrollmentsByTerm, enrollmentsByYear } = await loadEvaluationSiblings(academyId, saved);
  for (const one of enrollmentsByTerm) await changeEvaluation(academyId, one, pick(written));
  for (const one of enrollmentsByYear) await changeEvaluation(academyId, one, pick(yearly));
  return written;
};

/**
 * 수강의 교과목을 바꾸고, 새 교과목의 평가를 함께 쓰는 수강과 평가를 맞춘다.
 * 상대에게 쓴 값이 있으면 이 수강이 그 값을 받고, 없으면 이 수강의 값을 상대의 빈 칸에 넣는다.
 * @param {{ academyId: string, enrollment: object, subject: string[], items: Array<{ label: string, combineBy?: string }> }} args
 * @returns {Promise<{ labels: string[], before: unknown[], after: unknown[] }>} 이 수강에서 바뀐 항목
 */
export const moveEvaluationToSubject = async ({ academyId, enrollment, subject, items }) => {
  const byYear = hasSubject(subject)
    ? await Enrollment(academyId).find({
        _id: { $ne: enrollment._id },
        school: enrollment.school,
        year: enrollment.year,
        student: enrollment.student,
        subject,
      })
    : [];
  const byTerm = byYear.filter((one) => one.term === enrollment.term);

  const received = {};
  const shared = [];
  for (const { label, combineBy } of items) {
    const together = { term: byTerm, year: byYear }[combineBy] ?? [];
    if (!together.length) continue;
    const theirs = together[0].evaluation?.[label];
    if (theirs) received[label] = theirs;
    else shared.push({ label, together });
  }

  let before = {};
  const saved = await changeEvaluation(
    academyId,
    enrollment,
    (evaluation) => {
      before = evaluation;
      return received;
    },
    { fields: { subject } }
  );

  if (!saved) return { labels: [], before: [], after: [] };

  for (const one of byYear) {
    const values = Object.fromEntries(
      shared
        .filter(({ label, together }) => together.includes(one) && saved.evaluation?.[label])
        .map(({ label }) => [label, saved.evaluation[label]])
    );
    await changeEvaluation(academyId, one, (evaluation) => emptyOnly(evaluation, values));
  }
  const labels = Object.keys(received);
  return { labels, before: labels.map((label) => before[label] ?? ""), after: labels.map((label) => received[label]) };
};
