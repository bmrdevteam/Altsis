/**
 * 평가가 빈 학생 옆에 놓을 사실: 그 수업에서 내지 않은 활동과 다른 수업에 적힌 기록.
 * 「누가 왜 비어 있는지 다른 기록이랑 맞춰 봐 줘」에 모델이 평가와 학생 기록만 되풀이해 읽고, 안 낸 활동과 잇지 못했다(2027-01-01 vsW1).
 */
import { Enrollment, Syllabus } from "../../../models/index.js";
import { findLeads } from "../../../services/evaluationDraftLeads.js";

const STUDENTS = 10;

/** @param {{ courses: { classTitle: string, items: object[] }[], students: { name: string, missing?: string[] }[], enrolled: number }} found loadCourseEvaluations의 수업 하나 결과 */
export const loadBesideBlanks = async ({ academyId, schoolId, seasonId, userId, schoolWide, found }) => {
  const { enrolled } = found;
  const title = found.courses[0]?.classTitle;
  const items = found.courses[0]?.items || [];
  const begun = new Set(items.filter((item) => item.by !== "학생" && item.left > 0 && item.left < enrolled).map((item) => item.label)); // 전원이 빈 항목은 아직 시작 전이라 까닭을 찾을 것이 없다
  const blank = new Map((found.students || []).map((row) => [row.name, (row.missing || []).filter((label) => begun.has(label))]).filter(([, labels]) => labels.length));
  if (!title || !blank.size || blank.size > STUDENTS) return [];
  const course = await Syllabus(academyId).findOne({ season: seasonId, school: schoolId, classTitle: title, ...(schoolWide ? {} : { "teachers._id": userId }) }).select("_id").lean();
  if (!course) return [];
  const rows = await Enrollment(academyId).find({ syllabus: course._id, studentName: { $in: [...blank.keys()] } }).select("studentId studentName").lean();
  const ids = rows.map((row) => row.studentId);
  const { missed, elsewhere } = await findLeads({ academyId, syllabusId: course._id, seasonId, schoolId, userId, schoolWide, ids, labels: items.map((item) => item.label) });
  return rows.map((row) => ({ name: row.studentName, blank: blank.get(row.studentName), notSubmitted: missed.get(row.studentId) || [], otherCourses: (elsewhere.get(row.studentId) || []).map((one) => `${one.from}: ${one.text}`) }));
};
