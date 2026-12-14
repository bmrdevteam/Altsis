import { TFormEvaluation } from "./seasons";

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

  role?: "teacher" | "student";
  grade?: string;
  group?: string;
  teacher?: string;
  teacherId?: string;
  teacherName?: string;
  subTeacher?: string;
  subTeacherId?: string;
  subTeacherName?: string;

  memos: any[];
  permissionSyllabusV2: boolean;
  permissionEnrollmentV2: boolean;
  permissionEvaluationV2: boolean;
  formEvaluation: TFormEvaluation;
};
