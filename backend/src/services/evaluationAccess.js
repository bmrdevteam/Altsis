/**
 * 수강 한 건의 평가를 누가 쓰고 볼 수 있는지. 평가 저장(controllers/enrollments.updateEvaluation)과
 * 평가 파일(controllers/evaluationFiles)이 함께 쓴다.
 */
import { Registration, Season } from "../models/index.js";
import { isCourseTeacher } from "./duty.js";
import { PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import {
  isStudentEditableField,
  isTeacherEditableField,
  resolveFormEvaluation,
} from "../utils/evaluationForm.js";
import { studentSeesEvaluationField } from "../utils/docData.js";
import { isSchoolManager } from "../utils/schoolManager.js";

const sameId = (a, b) => String(a) === String(b);

const seasonForm = async (academyId, seasonId) =>
  (await Season(academyId).findById(seasonId).select("formEvaluation").lean())?.formEvaluation;

/** 이 등록으로 쓰는 평가 항목. 등록에 복사해 둔 것이 비어 있으면(학기와 맞추기 전) 학기 양식을 읽는다. */
export const formEvaluationForRegistration = async (academyId, registration) => {
  const own = registration?.formEvaluation;
  return own?.length ? own : resolveFormEvaluation([], await seasonForm(academyId, registration?.season));
};

/**
 * 이 사람이 이 수강에서 쓸 수 있는 평가 항목.
 * 담당 교사와 학교 관리자는 교사 항목을, 학생 본인은 학생 항목을 쓴다. 평가 기간(권한)이 닫혀 있으면
 * 학교 관리자만 쓴다.
 * @returns {Promise<{ items: Object[] } | { status: number, message: string }>}
 */
export const editableEvaluationItems = async (user, enrollment) => {
  const { academyId } = user;
  const manager = isSchoolManager(user, enrollment.school);
  const byMentor = manager || isCourseTeacher(user, enrollment);
  const byStudent = sameId(enrollment.student, user._id);
  if (!byMentor && !byStudent) return { status: 403, message: PERMISSION_DENIED };

  const registration = await Registration(academyId).findOne({
    season: enrollment.season,
    user: user._id,
  });
  if (!registration) return { status: 404, message: __NOT_FOUND("registration") };
  if (!registration.permissionEvaluationV2 && !manager) {
    return { status: 403, message: PERMISSION_DENIED };
  }

  const form = await formEvaluationForRegistration(academyId, registration);
  return {
    items: form.filter(
      (item) =>
        (byMentor && isTeacherEditableField(item)) ||
        (byStudent && isStudentEditableField(item))
    ),
  };
};

/**
 * 이 사람이 이 수강의 이 평가 항목을 볼 수 있는지. 평가 목록(services/studentEvaluations.js)과 같은 규칙이다:
 * 학교 관리자와 그 학교 교사는 모든 항목, 학생 본인과 그 학부모는 학생에게 열린 항목만.
 * @returns {Promise<boolean>}
 */
export const canViewEvaluationItem = async (user, enrollment, label) => {
  const { academyId } = user;
  const { school, student } = enrollment;
  if (isSchoolManager(user, school)) return true;
  if (isCourseTeacher(user, enrollment)) return true;
  if (await Registration(academyId).exists({ user: user._id, school, role: "teacher" })) return true;

  const family =
    sameId(student, user._id) ||
    Boolean(await Registration(academyId).exists({ school, user: student, "parents.user": user._id }));
  if (!family) return false;
  const form = resolveFormEvaluation([], await seasonForm(academyId, enrollment.season));
  return form.some((item) => item.label === label && studentSeesEvaluationField(item));
};
