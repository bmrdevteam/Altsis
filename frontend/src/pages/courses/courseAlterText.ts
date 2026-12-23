/**
 * 수업 화면이 Alter에게 보내는 글(문맥 이름·범위 설명·필드 이름).
 * 화면 문구가 아니라 AI가 읽는 글이라 사전으로 옮기지 않는다(#2687).
 */
import { COURSE_LIST_TAB, TCourseListTab } from "./courseTabKeys";

export const ALTER_LABEL_ENROLL = "수강 신청";
export const ALTER_LABEL_COURSE_LIST = "전체 수업 목록";

/** 첫 화면에서 지금 탭의 수업 목록을 가리키는 이름 */
export const courseListAlterLabel = (tab: TCourseListTab): string =>
  tab === COURSE_LIST_TAB.mentoring
    ? "담당 수업"
    : tab === COURSE_LIST_TAB.created
      ? "개설 수업"
      : tab === COURSE_LIST_TAB.enrolled
        ? "수강 현황"
        : "시간표·수강 수업";

// 담당·개설 수업의 요일·교시는 수업 자체의 시간이다. 시간표 탭(수강 수업만)과 대조해 "0개"라고 단정하지 않게(#704 재검증:
// 캘린더에는 같은 교시에 담당 수업 일정이 있는데 "시간표에 들어간 것 0개").
const TAUGHT_TIME_NOTE =
  "줄마다 적힌 요일·교시가 그 수업의 시간입니다. 수업 > 시간표 탭은 내가 수강생으로 등록한 수업만 그려 담당 수업이 빠질 수 있고, 캘린더에는 담당 수업이 같은 요일·교시에 수업 일정으로 나옵니다. 시간표에 없다고 말하려면 어느 화면 기준인지 밝히고 캘린더에는 있다는 것도 함께 말하세요.";

// 시간표 탭은 내가 수강생으로 등록한 수업만 그린다. 담당(멘토) 수업과 섞으면
// "배정 1개"와 "5개 모두 미배정"이 한 답에 같이 나온다(이슈 #704). 그려진 수 N을 화면이 세어 싣고,
// 담당 수업 시간은 기준을 밝혀 말하게 한다(#704 12-15 재시험: teacher03이 「시간표상 월5 배정」 뒤 「0개」로 뒤집힘).
export const courseListAlterScopeNote = (tab: TCourseListTab, enrolledCount: number): string =>
  tab === COURSE_LIST_TAB.mentoring
    ? `내가 담당 교사(멘토)로 맡은 수업입니다. ${TAUGHT_TIME_NOTE}`
    : tab === COURSE_LIST_TAB.created
      ? `내가 개설(작성)한 수업입니다. 담당 교사는 줄마다 따로 적혀 있습니다. ${TAUGHT_TIME_NOTE}`
      : `내가 수강생으로 등록한 수업만입니다. 이 시간표 탭에 그려진 수업은 ${enrolledCount}개이고, 내가 담당하는 수업은 이 탭에 그려지지 않습니다(담당 수업 탭에 있음). 담당 수업의 요일·교시를 말할 때는 「담당 수업 목록 기준」이라고 밝히고, 이 시간표 탭에 배정되어 있다거나 들어가 있다고 말하지 마세요. 같은 질문을 다시 받아도 이 두 기준을 나눠 같은 결론으로 답하세요.`;

/** 수업 개설·수정 화면의 문맥 이름 */
export const courseDraftAlterLabel = (mode: "add" | "edit", title: string): string => {
  const name = mode === "add" ? "수업 개설" : "수업 수정";
  return title ? `${name} · ${title}` : name;
};

/** 수업 개설·수정 화면에서 쓰고 있는 기본 칸 */
export const courseDraftAlterFields = (draft: {
  title: string;
  point: string;
  classroom: string;
  time: { label: string }[];
  limit: string;
}): Record<string, string> => ({
  수업명: draft.title,
  학점: draft.point,
  "강의실": draft.classroom,
  "수업 시간": draft.time.map((t) => t.label).join(", "),
  수강정원: draft.limit,
});

/** 담당 수업 화면 사용자 탭의 문맥 이름 */
export const courseUsersAlterLabel = (classTitle?: string): string =>
  classTitle ? `${classTitle} · 사용자` : "수업 · 사용자";

/** 담당 수업 화면 사용자 탭의 수강생 요약 */
export const courseUsersAlterSummary = (classTitle: string | undefined, count: number, limit?: number): string =>
  `수업 「${classTitle || "수업"}」 수강생 ${count}명${limit ? `(정원 ${limit}명)` : ""}`;

/** 수강생 한 명을 Alter 항목으로 */
export const courseUserAlterItem = (row: { studentGrade?: unknown; studentName?: unknown }) => {
  const fields: Record<string, string> = {};
  if (row.studentGrade) fields["학년"] = String(row.studentGrade);
  return { title: String(row.studentName || "학생"), fields };
};

/** 담당 수업 화면 평가 탭의 문맥 이름 */
export const courseEvaluationAlterLabel = (classTitle?: string): string =>
  classTitle ? `${classTitle} · 평가` : "평가";
