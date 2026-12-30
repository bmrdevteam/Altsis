/**
 * 강의계획서 초안이 넘긴 수업 개설 칸(수업명·교과·수강정원)을 수업 개설 화면 입력에 넣는다(#907).
 * 「창의융합 프로젝트처럼 '[그록 시험] AI 탐구' 수업 초안」에서 요청한 수업명과 기준 수업의 교과·정원이다.
 * 교과는 이번 학기 교과 목록에 있는 것만, 정원은 숫자만 넣는다. 새 수업 초안은 시간표 양식에서 고른 칸(time)과 강의실도 넘긴다
 * (서버 services/syllabusNewCourse.js). 학점은 화면이 시간 수로 채우므로 따로 넣지 않는다.
 */
export const COURSE_BASIC_KEYS = ["수업명", "교과", "학점", "시간", "강의실", "수강정원"] as const;

export type TCourseTime = { label: string; day: string; start: string; end: string };

type Setters = {
  subjects?: string[][];
  setTitle: (v: string) => void;
  setSubject: (v: string[]) => void;
  setLimit: (v: string) => void;
  setTime?: (v: TCourseTime[]) => void;
  setClassroom?: (v: string) => void;
};

export const applyCourseBasics = (
  basics: Record<string, string>,
  { subjects = [], setTitle, setSubject, setLimit, setTime, setClassroom }: Setters,
  time: TCourseTime[] = []
): { applied: number; skipped: number } => {
  let applied = 0;
  let skipped = 0;
  const title = String(basics["수업명"] ?? "").trim();
  if (title) {
    setTitle(title);
    applied += 1;
  }
  const subjectText = String(basics["교과"] ?? "").trim();
  if (subjectText) {
    const parts = subjectText.split(/\s*>\s*/);
    const match = subjects.find(
      (row) => Array.isArray(row) && row.length === parts.length && row.every((v, i) => String(v) === parts[i])
    );
    if (match) {
      setSubject([...match]);
      applied += 1;
    } else skipped += 1;
  }
  const limit = String(basics["수강정원"] ?? "").trim();
  if (limit) {
    if (/^\d+$/.test(limit)) {
      setLimit(limit);
      applied += 1;
    } else skipped += 1;
  }
  if (basics["시간"]) {
    if (time.length && setTime) {
      setTime(time);
      applied += 1;
    } else skipped += 1;
  }
  const room = String(basics["강의실"] ?? "").trim();
  if (room) {
    if (setClassroom) {
      setClassroom(room);
      applied += 1;
    } else skipped += 1;
  }
  return { applied, skipped };
};
