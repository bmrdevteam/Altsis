import i18n from "i18n";

/**
 * 학생 정보 — 그 학기 등록에 적힌 이름·학년·반·담임. 표의 「데이터」 칸이 `학교//student//name`으로 읽는다.
 * 값은 서버가 넣는다(backend/src/services/docStudentInfo.js).
 */
const SECTION = "student";

/** 고를 수 있는 순서대로. 서버의 STUDENT_NAMES와 같다. */
export const STUDENT_FIELDS = ["name", "userId", "grade", "group", "teacher"] as const;
export type TStudentField = (typeof STUDENT_FIELDS)[number];

const FIELD_LABEL = {
  name: "editor:student.name",
  userId: "editor:student.userId",
  grade: "editor:student.grade",
  group: "editor:student.group",
  teacher: "editor:student.teacher",
} as const;

export const studentLocation = (schoolId: string, field: TStudentField) => `${schoolId}//${SECTION}//${field}`;
export const studentFieldName = (field: TStudentField) => i18n.t(FIELD_LABEL[field]);

export const isStudentLocation = (location: unknown): location is string => typeof location === "string" && location.split("//")[1] === SECTION;

/** 학생 정보 자리의 화면 이름. 학생 정보가 아니면 undefined. */
export const studentLabelOf = (location: unknown): string | undefined => {
  if (!isStudentLocation(location)) return undefined;
  const field = location.split("//")[2];
  return field in FIELD_LABEL ? studentFieldName(field as TStudentField) : field;
};
