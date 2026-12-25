import { TRegistration } from "types/registrations";
import { gradeLabel } from "utils/gradeLabel";

export type StudentOption = {
  rid: string;
  uid: string;
  label: string;
  /** 한 줄 이름: 이름 · 학번 · 학년 */
  summary: string;
  /** 목록·이름표용: 학년 · 담임 · 그룹 · 학번 */
  description: string;
  searchText: string;
};

export const toStudentOption = (reg: TRegistration): StudentOption => {
  const summary = [reg.userName, reg.userId, gradeLabel(reg.grade)]
    .filter(Boolean)
    .join(" · ");
  const description = [gradeLabel(reg.grade), reg.teacherName, reg.group, reg.userId]
    .filter(Boolean)
    .join(" · ");
  return {
    rid: reg._id,
    uid: reg.user,
    label: reg.userName,
    summary,
    description,
    searchText: [
      reg.userName,
      reg.userId,
      reg.grade,
      gradeLabel(reg.grade),
      reg.teacherName,
      reg.group,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase(),
  };
};

export const filterStudentOptions = (
  options: StudentOption[],
  query: string,
  maxResults: number
): StudentOption[] => {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return options.slice(0, maxResults);
  return options
    .filter((opt) => opt.searchText.includes(trimmed))
    .slice(0, maxResults);
};
