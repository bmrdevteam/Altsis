import { TSchool } from "types/schools";

/** 학교가 학부모에게 수업 목록을 열어 두었는지. 값이 없으면 열림이다(서버의 parentCoursesOpen과 같다). */
export const parentCoursesOpen = (school?: Pick<TSchool, "parentAccess"> | null): boolean =>
  school?.parentAccess?.courses !== false;
