import { isParentAccount } from "utils/duty";
import { isSchoolManager, TSchoolManagerUser } from "utils/schoolManager";
import { TFormEvaluation } from "types/seasons";

/** 저장 전·구 데이터는 auth·authOption이 빠질 수 있다. */
type TEvalField = {
  label?: string;
  type?: TFormEvaluation[number]["type"];
  options?: string[];
  authOption?: TFormEvaluation[number]["authOption"];
  auth?: {
    edit?: { student?: boolean; teacher?: boolean };
    view?: { student?: boolean; teacher?: boolean };
  };
};

export type TEvalColumn = {
  text: string;
  key: string;
  type: "input" | "input-number" | "select" | "text" | "file";
  /** file 칸에서 올리고 지울 수 있는지 */
  editable?: boolean;
  option?: string[];
  whiteSpace?: "pre-wrap";
  maxLines?: number;
  inputMinHeight?: string;
};

type TCourseTeacher = {
  _id?: unknown;
  userId?: string;
};

type TMentorUser = TSchoolManagerUser & {
  _id?: unknown;
  userId?: string;
  isParent?: boolean;
};

/**
 * 등록에 복사된 평가 양식이 비어 있으면 학기 양식을 쓴다.
 */
export const resolveFormEvaluation = (
  registrationForm: readonly TEvalField[] | null | undefined,
  seasonForm: readonly TEvalField[] | null | undefined
): TFormEvaluation => {
  if (Array.isArray(registrationForm) && registrationForm.length > 0) {
    return registrationForm as TFormEvaluation;
  }
  return (Array.isArray(seasonForm) ? seasonForm : []) as TFormEvaluation;
};

const readBool = (
  container: { teacher?: boolean; student?: boolean } | undefined,
  key: "teacher" | "student"
): boolean | undefined => {
  if (!container) return undefined;
  const value = container[key];
  if (value === true || value === false) return value;
  return undefined;
};

export const isTeacherEditableField = (
  item: TEvalField | null | undefined
): boolean => {
  if (!item?.label) return false;
  const explicit = readBool(item.auth?.edit, "teacher");
  if (explicit !== undefined) return explicit;
  const option = item.authOption || "editByTeacher";
  return (
    option === "editByTeacher" || option === "editByTeacherAndStudentCanView"
  );
};

/**
 * 교사가 글·숫자로 쓰는 칸인지. 파일 칸은 화면에서 올리므로 글로 채우는 길(CSV·활동 가져오기, Alter)에서 뺀다.
 */
export const isTeacherTextField = (
  item: TEvalField | null | undefined
): boolean => isTeacherEditableField(item) && item?.type !== "file";

/** 표·CSV에 글로 적을 수 있는 칸: 교사가 쓰거나 학생에게 보이는 칸 가운데 파일이 아닌 것 */
export const isTextColumnField = (
  item: TEvalField | null | undefined
): boolean =>
  (isTeacherEditableField(item) || isStudentViewField(item)) &&
  item?.type !== "file";

export const isStudentViewField = (
  item: TEvalField | null | undefined
): boolean => {
  if (!item?.label) return false;
  const explicit = readBool(item.auth?.view, "student");
  if (explicit !== undefined) return explicit;
  const option = item.authOption || "editByTeacher";
  return (
    option === "editByStudent" || option === "editByTeacherAndStudentCanView"
  );
};

/** 평가 항목의 권한(auth)을 평가자 선택에서 만든다. 서버의 evaluationAuthOf와 같다. */
export const evaluationAuthOf = (
  authOption: TFormEvaluation[number]["authOption"]
): TFormEvaluation[number]["auth"] => {
  const byStudent = authOption === "editByStudent";
  return {
    edit: { student: byStudent, teacher: !byStudent },
    view: {
      student: byStudent || authOption === "editByTeacherAndStudentCanView",
      teacher: true,
    },
  };
};

/**
 * 이 수업의 평가를 열 수 있는지.
 * 학교 관리자·아카데미 관리자는 담당 교사 목록이 비어 있어도 연다. 학부모 전용 계정은 명단에 남아 있어도 담당이 아니다.
 */
export const isCourseMentor = (
  user: TMentorUser,
  syllabus:
    | { school?: unknown; teachers?: TCourseTeacher[] | null }
    | null
    | undefined,
  schoolRef?: unknown
): boolean => {
  if (isSchoolManager(user, syllabus?.school ?? schoolRef)) return true;
  if (isParentAccount(user)) return false;
  const meId = user?._id != null ? String(user._id) : "";
  const meLogin = user?.userId ?? "";
  const teacherList = syllabus?.teachers;
  const teachers = Array.isArray(teacherList) ? teacherList : [];
  return teachers.some(
    (teacher) =>
      (meLogin !== "" && teacher?.userId === meLogin) ||
      (meId !== "" && teacher?._id != null && String(teacher._id) === meId)
  );
};

const fileColumn = (label: string, editable: boolean): TEvalColumn => ({
  text: label,
  key: `evaluation.${label}`,
  type: "file",
  editable,
});

/** 읽기만 하는 칸 */
const viewColumn = (item: TEvalField & { label: string }): TEvalColumn =>
  item.type === "file" ? fileColumn(item.label, false) : textColumn(item.label);

const textColumn = (label: string): TEvalColumn => ({
  text: label,
  key: `evaluation.${label}`,
  type: "text",
  whiteSpace: "pre-wrap",
  maxLines: 4,
});

/**
 * 멘토링 평가 표의 열.
 * canEdit이면 교사 입력 칸을 만들고, 아니면 라벨을 읽기 전용으로 모두 보여 준다.
 */
export const buildMentorEvaluationColumns = (
  formEvaluation: readonly TEvalField[] | null | undefined,
  canEdit: boolean
): TEvalColumn[] => {
  const items = Array.isArray(formEvaluation) ? formEvaluation : [];
  if (!canEdit) {
    return items.flatMap((item) =>
      item?.label ? [viewColumn({ ...item, label: item.label })] : []
    );
  }

  const columns: TEvalColumn[] = [];
  for (const item of items) {
    if (!item?.label) continue;
    const key = `evaluation.${item.label}`;
    if (isTeacherEditableField(item)) {
      if (item.type === "file") {
        columns.push(fileColumn(item.label, true));
      } else if (item.type === "input-number") {
        columns.push({ text: item.label, key, type: "input-number" });
      } else if (item.type === "select") {
        columns.push({
          text: item.label,
          key,
          type: "select",
          option: item.options,
        });
      } else {
        columns.push({
          text: item.label,
          key,
          type: "input",
          inputMinHeight: "72px",
        });
      }
    } else if (
      isStudentViewField(item) ||
      item.auth?.view?.teacher === true
    ) {
      columns.push(viewColumn({ ...item, label: item.label }));
    }
  }
  return columns;
};
