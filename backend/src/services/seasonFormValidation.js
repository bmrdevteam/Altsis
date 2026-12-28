import { Enrollment, Form, Registration, Syllabus } from "../models/index.js";
import { logger } from "../log/logger.js";
import { isEmptyValue } from "../utils/isEmptyValue.js";
import { keepsWrittenItems } from "./evaluationFormItems.js";
import { compareSyllabusForms } from "./syllabusFormCells.js";

// 기존 import 호환을 위해 재노출한다.
export { isEmptyValue };

export const hasEvaluationData = async (academyId, seasonId) => {
  // evaluation은 암호화 필드라 DB에서 내용 조회가 불가능하므로,
  // Enrollment에 비정규화한 비암호화 플래그(hasEvaluation)를 인덱스로 조회한다.
  // 복호화 없이 O(인덱스) 비용으로 판별한다.
  //
  // 플래그 도입 이전에 생성된 enrollment에는 hasEvaluation 필드가 존재하지 않는다.
  // 이런 레거시 데이터는 평가 데이터 유무를 알 수 없으므로 보수적으로 "있음"으로 간주해 잠근다.
  // 따라서 명시적으로 false로 계산된 경우(= 평가 데이터 없음)만 수정 가능하도록,
  // hasEvaluation !== false(필드 없음 또는 true)인 enrollment가 하나라도 있으면 잠근다.
  return (
    (await Enrollment(academyId).countDocuments({
      season: seasonId,
      hasEvaluation: { $ne: false },
    })) > 0
  );
};

/**
 * 학기에서 한 명에게라도 값을 쓴 평가 항목의 이름.
 * evaluation은 암호화 칸이라 풀어서 읽는다. 값이 없다고 표시된 수강은 읽지 않는다.
 * @returns {Promise<Set<string>>}
 */
export const writtenEvaluationLabels = async (academyId, seasonId) => {
  const labels = new Set();
  const cursor = Enrollment(academyId)
    .find({ season: seasonId, hasEvaluation: { $ne: false } })
    .select("+evaluation _ct _ac")
    .cursor();
  for await (const enrollment of cursor) {
    for (const [label, value] of Object.entries(enrollment.evaluation || {})) {
      if (!isEmptyValue(value)) labels.add(label);
    }
  }
  return labels;
};

/** 학기의 평가 양식을 바꿔도 되는지. 값을 쓴 항목은 그대로 있어야 하고, 나머지는 더하거나 고치거나 지울 수 있다. */
export const canApplyEvaluationForm = async (academyId, season, nextForm) =>
  keepsWrittenItems(
    season.formEvaluation,
    nextForm,
    await writtenEvaluationLabels(academyId, season._id)
  );

/** 학기에서 내용을 쓴 강의계획서들의 info */
export const writtenSyllabusInfos = async (academyId, seasonId) => {
  const syllabuses = await Syllabus(academyId)
    .find({ season: seasonId })
    .select("info");
  return syllabuses
    .map((syllabus) => syllabus.info)
    .filter((info) => !isEmptyValue(info));
};

export const hasSyllabusInfoData = async (academyId, seasonId) =>
  (await writtenSyllabusInfos(academyId, seasonId)).length > 0;

/**
 * 학기의 강의계획서 양식을 새 양식으로 바꿔도 되는지. 내용을 쓴 계획서가 없으면 언제나 되고,
 * 있으면 쓴 칸이 모두 남는 양식(칸을 더한 양식)만 된다.
 */
export const canApplySyllabusForm = async (academyId, season, nextData) => {
  const infos = await writtenSyllabusInfos(academyId, season._id);
  return (
    infos.length === 0 ||
    compareSyllabusForms(season.formSyllabus?.data, nextData, infos).safe
  );
};

/**
 * 이미 쓴 계획서가 있어 다른 양식으로 바꿀 수 없는 학기에, 쓴 내용을 그대로 두고 반영할 수 있는 양식들.
 * (지금 양식에 칸을 더했거나 모양만 바꾼 양식)
 * @returns {Promise<{ written: number, forms: { _id: string, title: string, added: string[] }[] }>}
 */
export const listSyllabusFormUpdates = async (academyId, season) => {
  const infos = await writtenSyllabusInfos(academyId, season._id);
  if (infos.length === 0) return { written: 0, forms: [] };

  // 학기에 저장할 때와 같은 toObject()로 견준다(빈 객체를 지우는 것까지 같아야 바뀐 것만 남는다).
  const forms = await Form(academyId)
    .find({ type: "syllabus", archived: { $ne: true } })
    .select("title data");
  const current = season.formSyllabus?.data;
  return {
    written: infos.length,
    forms: forms.flatMap((form) => {
      const { safe, changed, added } = compareSyllabusForms(current, form.toObject().data, infos);
      return safe && changed
        ? [{ _id: String(form._id), title: form.title, added }]
        : [];
    }),
  };
};

export const hasTimetableData = async (academyId, seasonId) => {
  return (
    (await Syllabus(academyId).countDocuments({
      season: seasonId,
      "time.0": { $exists: true },
    })) > 0
  );
};

export const getSeasonFormUsage = async (academyId, seasonId) => {
  const [evaluation, syllabus, timetable] = await Promise.all([
    hasEvaluationData(academyId, seasonId),
    hasSyllabusInfoData(academyId, seasonId),
    hasTimetableData(academyId, seasonId),
  ]);

  return { evaluation, syllabus, timetable };
};

/**
 * 학기의 학년도/학기명을 하위 문서(Registration/Syllabus/Enrollment)에 전파한다.
 * 일부만 반영되면 평가 연동(combineBy="year")과 표시값이 어긋날 수 있으므로,
 * 실패 시 호출자가 재시도할 수 있도록 에러를 그대로 전파한다(연산은 멱등).
 */
export const syncSeasonYearTerm = async (academyId, seasonId, year, term) => {
  const filter = { season: seasonId };
  const update = { year, term };

  await Registration(academyId).updateMany(filter, update);
  await Syllabus(academyId).updateMany(filter, update);
  await Enrollment(academyId).updateMany(filter, update);
};

/**
 * 평가 양식을 Registration.formEvaluation에 동기화한다.
 * Season과 Registration이 어긋나면 권한/표시가 깨지므로 실패 시 에러를 전파한다.
 */
export const syncRegistrationFormEvaluation = async (
  academyId,
  seasonId,
  formEvaluation
) => {
  const result = await Registration(academyId).updateMany(
    { season: seasonId },
    { formEvaluation }
  );
  logger.info(
    `[seasonForm] synced formEvaluation to ${result.modifiedCount ?? 0} registrations (season: ${seasonId})`
  );
};
