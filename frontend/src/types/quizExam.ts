import { TAltForm } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";

/** 퀴즈의 시험 설정(settings.quizSettings.exam) */
export type TQuizExamSettings = {
  enabled: boolean;
  /** 시간 제한(분). 0이면 제한 없음 */
  minutes: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  oneByOne: boolean;
  logLeave: boolean;
  blockCopy: boolean;
  alterOff: boolean;
};

/** 내 시험 상태. none은 아직 열리지 않았거나 마감되어 시작할 수 없는 것 */
export type TMyExam = {
  stage: "none" | "ready" | "active" | "done";
  /** 서버 시각. 화면의 시계는 이것과 맞춘다 */
  now: string;
  endsAt: string | null;
  minutes: number;
  questionCount: number;
  seed: number;
  submittedBy?: "person" | "time";
};

export type TMyExamAnswer = { exam?: TMyExam; form: TAltForm; row: TAltSheetRow | null };

/** 교사가 보는 한 사람의 응시 */
export type TExamAttempt = {
  userId: string;
  userName: string;
  startedAt?: string;
  endsAt: string | null;
  submittedAt?: string;
  submittedBy?: "person" | "time";
  extraMinutes: number;
  leaves: { at: string; seconds: number }[];
};
