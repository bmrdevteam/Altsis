import { TRegistrationParent, TRegistrationRole } from "./registrations";
export type TFormEvaluation = {
  label: string;
  type: "input" | "input-number" | "select" | "file";
  options: string[];
  combineBy: "term" | "year";
  authOption:
    | "editByStudent"
    | "editByTeacher"
    | "editByTeacherAndStudentCanView";
  auth: {
    edit: {
      student: boolean;
      teacher: boolean;
    };
    view: {
      student: boolean;
      teacher: boolean;
    };
  };
}[];

export type TPermissionException = {
  registration: string;
  role: string;
  user: string;
  userId: string;
  userName: string;
  isAllowed: boolean;
};

export type TPermission = {
  teacher: boolean;
  student: boolean;
  exceptions: TPermissionException[];
};

export type TFormTimetable = {
  title: string;
  data: any[];
};

export type TAiReference = {
  title: string;
  content: string;
  fileName?: string;
  fileKey?: string;
  fileSize?: number;
  mimeType?: string;
};

export type TAiPermission = {
  teacher: boolean;
  student: boolean;
};

export type TAiSettings = {
  enabled: boolean;
  permission: TAiPermission;
  guidelines: string;
  references: TAiReference[];
  /** 양식 필드명 → 모범 문장 (하위 호환) */
  examples?: Record<string, string>;
  /** 모범으로 쓸 기존 강의계획서 ID (최대 2개) */
  exampleSyllabusIds?: string[];
};

export type TSeason = {
  _id: string;
  school: string;
  classrooms: string[];
  subjects: {
    label: string[];
    data: string[][];
  };
  year: string;
  term: string;
  period?: {
    start?: string;
    end?: string;
  };
  minCredit?: number;
  maxCredit?: number;
  permissionSyllabusV2: TPermission;
  permissionEnrollmentV2: TPermission;
  permissionEvaluationV2: TPermission;
  formTimetable: TFormTimetable;
  formSyllabus: any;
  formEvaluation: TFormEvaluation;
  aiSettings?: TAiSettings;
  isActivated: boolean;
  isActivatedFirst: boolean;
};

/** 학기 양식마다 쓴 자료가 있는지(있으면 다른 양식으로 바꿀 수 없다) */
export type TSeasonFormUsage = {
  evaluation: boolean;
  syllabus: boolean;
  timetable: boolean;
};

/** 이미 쓴 계획서를 그대로 두고 학기에 반영할 수 있는 강의계획서 양식들 */
export type TSyllabusFormUpdates = {
  /** 내용을 쓴 계획서 수 */
  written: number;
  forms: { _id: string; title: string; added: string[] }[];
};

export type TSeasonRegistration = {
  _id: string;
  user: string;
  userId: string;
  userName: string;
  role?: TRegistrationRole;
  grade?: string;
  teacher?: string;
  teacherId?: string;
  teacherName?: string;
  subTeacher?: string;
  subTeacherId?: string;
  subTeacherName?: string;
  group?: string;
  parents?: TRegistrationParent[];
  /** 등록한 사용자 계정이 활성인지 (false = 졸업·퇴직으로 비활성화됨) */
  userActive?: boolean;
};

export type TSeasonWithRegistrations = TSeason & {
  registrations: TSeasonRegistration[];
};
