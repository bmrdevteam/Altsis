import { TFormEvaluation } from "./seasons";

export type TRegistrationRole = "teacher" | "student" | "parent";

export type TRegistrationParent = {
  user: string;
  userId: string;
  userName: string;
};

export type TRegistration = {
  _id: string;
  /** 등록한 사용자 계정이 활성인지 (false = 졸업·퇴직으로 비활성화됨) */
  userActive?: boolean;
  school: string;
  season: string;
  period?: {
    start: string;
    end: string;
  };
  year: string;
  term: string;
  isActivated: boolean;

  user: string;
  userId: string;
  userName: string;

  role?: TRegistrationRole;
  grade?: string;
  group?: string;
  teacher?: string;
  teacherId?: string;
  teacherName?: string;
  subTeacher?: string;
  subTeacherId?: string;
  subTeacherName?: string;
  /** 이 학생의 학부모(학생 등록에만). 학교 관리자와 학부모 본인에게만 온다 */
  parents?: TRegistrationParent[];

  memos: any[];
  permissionSyllabusV2: boolean;
  permissionEnrollmentV2: boolean;
  permissionEvaluationV2: boolean;
  formEvaluation: TFormEvaluation;
};
