/**
 * 한 학생의 한 학교 평가 전체(GET /enrollments/evaluation?school&student).
 * 문서·목표·수강 화면이 쓴다. 판정은 services/docData.js와 같은 규칙이다:
 * - 학교 관리자, 그 학교 교사: 모든 평가 항목
 * - 학생 본인: 그 학기 평가 양식에서 학생에게 열린 항목만(교사 전용 항목은 서버에서부터 내리지 않는다)
 * - 그 학생의 학부모: 학생 본인과 같은 항목
 * 예전에는 어느 학교든 교사 등록이 하나만 있어도 통과했고, 학생 본인에게 교사 전용 항목도 내려갔다.
 */
import _ from "lodash";
import { Enrollment, Registration, Season } from "../models/index.js";
import { FIELD_INVALID, PERMISSION_DENIED } from "../messages/index.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { studentEvaluation, studentEvaluationLabelsBySeason } from "../utils/docData.js";
import { hideOthersPrivateFields, isObjectIdString } from "./enrollmentAccess.js";

/**
 * @returns {Promise<{ status: number, body: object }>}
 */
export const listStudentEvaluations = async (user, school, student) => {
  if (!isObjectIdString(school)) return { status: 400, body: { message: FIELD_INVALID("school") } };
  if (!isObjectIdString(student)) return { status: 400, body: { message: FIELD_INVALID("student") } };
  const { academyId } = user;
  const isOwnData = String(user._id) === student;
  const staff = isSchoolManager(user, school);
  const teacher =
    !staff &&
    Boolean(await Registration(academyId).exists({ user: user._id, school, role: "teacher" }));
  // 학부모: 그 학교에서 이 학생의 학부모로 연결돼 있으면 학생 본인이 보는 만큼 본다(#2363).
  const parent =
    !isOwnData &&
    !staff &&
    !teacher &&
    Boolean(await Registration(academyId).exists({ school, user: student, "parents.user": user._id }));
  if (!isOwnData && !staff && !teacher && !parent) {
    return { status: 403, body: { message: PERMISSION_DENIED } };
  }

  // evaluation은 암호화 칸이라 lean 없이 읽어 풀린 값을 쓴다.
  // 메모·임시 저장은 수강생 본인만 본다(수강 목록과 같은 규칙).
  const found = await Enrollment(academyId).find({ school, student }).select("-info");
  const enrollments = hideOthersPrivateFields(found.map((doc) => doc.toObject()), user._id);
  if (staff || teacher) return { status: 200, body: { enrollments } };

  const seasons = await Season(academyId)
    .find({ _id: { $in: _.uniq(enrollments.map((e) => String(e.season))) } })
    .select("formEvaluation")
    .lean();
  const labels = studentEvaluationLabelsBySeason(seasons);
  return {
    status: 200,
    body: {
      enrollments: enrollments.map((enrollment) => ({
        ...enrollment,
        evaluation: studentEvaluation(enrollment, labels),
      })),
    },
  };
};
