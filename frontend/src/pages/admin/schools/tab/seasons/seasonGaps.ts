/**
 * 학기를 활성화하기 전에 볼 것: 비어 있는 것과 이미 열려 있는 권한.
 * 서버의 학기 준비 상태(backend/src/alter/tools/lib/seasonSetup.js)와 같은 것을 센다.
 * @module pages/admin/schools/tab/seasons/seasonGaps
 */
import i18n from "i18n";
import { TSeasonWithRegistrations } from "types/seasons";

const filled = (value?: string) => Boolean(value && value.trim());

/** 비어 있는 것의 이름들 */
export const seasonGaps = (season: TSeasonWithRegistrations): string[] => {
  const registrations = season.registrations ?? [];
  const students = registrations.filter((reg) => reg.role === "student");
  const noGrade = students.filter((reg) => !filled(reg.grade)).length;
  const noTeacher = students.filter((reg) => !reg.teacher).length;
  const gaps: string[] = [];
  if (!season.period?.start || !season.period?.end) gaps.push(i18n.t("admin:seasons.gap.period"));
  if (!registrations.some((reg) => reg.role === "teacher")) gaps.push(i18n.t("admin:ai.teacher"));
  if (students.length === 0) gaps.push(i18n.t("admin:goals.student"));
  if (!season.subjects?.data?.length) gaps.push(i18n.t("admin:seasons.tab.subjects"));
  if (!season.classrooms?.some(filled)) gaps.push(i18n.t("admin:seasons.tab.classrooms"));
  if (!season.formTimetable) gaps.push(i18n.t("admin:forms.type.timetable"));
  if (!season.formSyllabus) gaps.push(i18n.t("admin:forms.type.syllabus"));
  if (!season.formEvaluation?.length) gaps.push(i18n.t("admin:seasons.form.evaluation"));
  if (noGrade > 0) gaps.push(i18n.t("admin:seasons.gap.noGrade", { n: noGrade }));
  if (noTeacher > 0) gaps.push(i18n.t("admin:seasons.gap.noTeacher", { n: noTeacher }));
  return gaps;
};

/** 교사나 학생 모두에게 이미 열려 있는 권한의 이름들(학기를 복사하면 지난 학기 것이 따라온다) */
export const openPermissions = (season: TSeasonWithRegistrations): string[] => {
  const isOpen = (permission?: { teacher: boolean; student: boolean }) =>
    Boolean(permission?.teacher || permission?.student);
  const open: string[] = [];
  if (isOpen(season.permissionSyllabusV2)) open.push(i18n.t("admin:seasons.perm.type.syllabus"));
  if (isOpen(season.permissionEnrollmentV2)) open.push(i18n.t("admin:seasons.perm.type.enrollment"));
  if (isOpen(season.permissionEvaluationV2)) open.push(i18n.t("admin:seasons.perm.type.evaluation"));
  return open;
};

/** 「활성화」를 눌렀을 때 묻는 글. 처음 여는 학기에만 볼 것을 덧붙인다 */
export const activateQuestion = (season: TSeasonWithRegistrations): string => {
  const lines = [i18n.t("admin:seasons.basic.activateConfirm")];
  if (season.isActivatedFirst) return lines[0];
  const gaps = seasonGaps(season);
  const open = openPermissions(season);
  if (gaps.length > 0) lines.push(i18n.t("admin:seasons.basic.activateGaps", { gaps: gaps.join(", ") }));
  if (open.length > 0) lines.push(i18n.t("admin:seasons.basic.activateOpen", { open: open.join(", ") }));
  lines.push(i18n.t("admin:seasons.basic.activateForms"));
  return lines.join("\n\n");
};
