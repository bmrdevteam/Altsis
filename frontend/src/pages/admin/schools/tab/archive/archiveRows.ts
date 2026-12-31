/** 기록 양식 표의 한 줄: 저장된 항목과 표의 값을 오가고, 권한과 「AI에 보내기」 열을 만든다. */
import i18n from "i18n";
import {
  AUTH_MANAGER_VALUES,
  AUTH_PARENT_VALUES,
  AUTH_STUDENT_VALUES,
  AUTH_TEACHER_VALUES,
  authOptions,
  authValueOf,
  TSchoolFormArchiveItem,
} from "types/schools";

export type TArchiveRow = {
  label: string;
  dataType: "array" | "object" | "";
  authTeacher: string;
  authStudent: string;
  authParent?: string;
  authManager: string;
  sendToAi: boolean;
};

/** 고르기 칸은 값(키)을 주고받는다. 없는 값은 「미설정」으로 */
const authOf = (one: any) => ({
  authTeacher: authValueOf(AUTH_TEACHER_VALUES, one.authTeacher),
  authStudent: authValueOf(AUTH_STUDENT_VALUES, one.authStudent),
  authParent: authValueOf(AUTH_PARENT_VALUES, one.authParent),
  authManager: authValueOf(AUTH_MANAGER_VALUES, one.authManager),
});

export const toArchiveRow = (item: TSchoolFormArchiveItem) => ({ ...item, ...authOf(item), sendToAi: !item.keepFromAi });

export const toArchiveItem = (row: any): TSchoolFormArchiveItem => ({
  label: row.label,
  dataType: row.dataType !== "" ? row.dataType : "array",
  ...authOf(row),
  keepFromAi: row.sendToAi === false,
  fields: row.fields ?? [],
});

export const archivePermissionColumns = (): any[] => {
  const small = { fontSize: "12px", fontWeight: "600", textAlign: "center" };
  const pick = (text: string, key: string, values: Parameters<typeof authOptions>[0], width = "120px") => ({ text, key, ...small, width, type: "select", option: authOptions(values) });
  return [
    pick(i18n.t("admin:schools.archive.teacherPerm"), "authTeacher", AUTH_TEACHER_VALUES, "180px"),
    pick(i18n.t("admin:schools.archive.studentPerm"), "authStudent", AUTH_STUDENT_VALUES),
    pick(i18n.t("admin:schools.archive.parentPerm"), "authParent", AUTH_PARENT_VALUES),
    pick(i18n.t("admin:schools.archive.adminPerm"), "authManager", AUTH_MANAGER_VALUES),
    { text: i18n.t("admin:schools.archive.sendToAi"), key: "sendToAi", ...small, width: "100px", type: "toggle", defaultOn: true },
  ];
};
