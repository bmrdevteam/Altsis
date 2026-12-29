/**
 * 평가를 함께 쓰는 수강(같은 학생·같은 교과목)을 찾는 규칙 한 곳.
 * 수강신청, 평가 저장, 보드·CSV 가져오기, 교과목 바꾸기가 모두 이 규칙을 쓴다.
 *
 * 교과목은 필수가 아니라 비어 있을 수 있다. 빈 값끼리 "같은 과목"으로 보면 서로 다른 수업의 평가가 덮어써지므로,
 * 교과목이 정해진 수업만 묶는다.
 */
import { Enrollment } from "../models/index.js";

/** 교과목이 정해졌는지. 빈 배열과 빈 글자만 든 배열은 정해지지 않은 것이다. */
export const hasSubject = (subject) =>
  Array.isArray(subject) && subject.some((name) => String(name ?? "").trim() !== "");

/**
 * @param {string} academyId
 * @param {object} enrollment 지금 고치는 수강
 * @returns {Promise<{ enrollmentsByTerm: object[], enrollmentsByYear: object[] }>}
 *   enrollmentsByTerm: 같은 학기, enrollmentsByYear: 같은 학년도의 다른 학기
 */
export const loadEvaluationSiblings = async (academyId, enrollment) => {
  if (!hasSubject(enrollment.subject)) return { enrollmentsByTerm: [], enrollmentsByYear: [] };
  const same = {
    _id: { $ne: enrollment._id },
    student: enrollment.student,
    subject: enrollment.subject,
  };
  const [enrollmentsByTerm, enrollmentsByYear] = await Promise.all([
    Enrollment(academyId)
      .find({ ...same, season: enrollment.season })
      .select("+evaluation"),
    Enrollment(academyId)
      .find({
        ...same,
        school: enrollment.school,
        year: enrollment.year,
        term: { $ne: enrollment.term },
      })
      .select("+evaluation"),
  ]);
  return { enrollmentsByTerm, enrollmentsByYear };
};
