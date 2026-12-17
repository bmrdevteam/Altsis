/**
 * 하루 정리의 상담 전 준비: 상담 제목에 나온 학생을 실제로 찾아 본 결과 한 줄.
 *
 * 예전에는 학생을 못 찾아도 "관련 학생 기록을 미리 볼 수 있음"이라고 적어, 모델이 그 약속을 믿고 학생 기록·맡은 학생을
 * 차례로 다시 찾았다(2026-12-17 daybrief2 db2-before-consult, 명부에 없는 학생이라 둘 다 빈손). 하루 정리가 이미
 * 찾아 본 사실(내 수업 평가 빈칸 / 내 수업 학생은 아니지만 학교 기록 있음 / 이 학기 학교 명부에 없음)을 말하면
 * 모델이 같은 것을 다시 찾지 않는다.
 */
import { studentGapNote } from "./evaluationGaps.js";
import { loadStudentRecords } from "./studentRecords.js";

/**
 * @param {{ academyId: string, schoolId: object, seasonId: string, user: object, registration?: object }} scope
 * @param {{ name: string, notStarted?: Set<string>, loadEvals: Function, loadRecords?: Function }} input
 * @returns {Promise<string>} 상담 전 준비 한 줄. 학생 이름이 없거나 읽기에 실패하면 "".
 */
export const meetingStudentNote = async (scope, { name, notStarted = new Set(), loadEvals, loadRecords = loadStudentRecords }) => {
  if (!name || !scope?.seasonId) return "";
  const { academyId, schoolId, seasonId, user, registration } = scope;
  const evals = await loadEvals({ academyId, schoolId, seasonId, userId: user?._id, student: name }).catch(() => null);
  const gap = studentGapNote(name, evals, notStarted);
  if (gap) return gap;
  const found = await loadRecords({ academyId, schoolId, seasonId, user, registration, student: name }).catch(() => null);
  if (!found) return "";
  if (found.student) {
    const count = found.readableItems || 0;
    return `${name} 학생은 내 수업 학생이 아님(학교 기록 ${count ? `볼 수 있는 항목 ${count}개` : "볼 수 있는 항목 없음"})`;
  }
  const matches = found.matches || [];
  if (matches.length > 1) return `${name}(으)로 찾은 학생 ${matches.length}명${found.moreMatches ? " 이상" : ""}: 누구인지 정해야 기록을 볼 수 있음`;
  return `${name} 학생은 이번 학기 이 학교 명부에 없음(미리 볼 학생 기록 없음)`;
};
