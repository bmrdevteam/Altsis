import type { TNextActivity } from "types/activityLink";
import { TBoardMembers } from "./board";
import { TQuizExamSettings } from "./quizExam";

export type TFormFileAttachment = {
  originalName: string;
  key: string;
  mimeType?: string;
  size?: number;
};

export type TFormDocLink = {
  title?: string;
  url: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
};

export type TAltFormFieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "multiDate"
  | "time"
  | "file"
  | "select"
  | "multiSelect"
  | "checkbox"
  | "radio"
  | "userSelect"
  | "rating"
  | "scale"
  | "counter"
  | "approval"
  | "circulation"
  | "link"
  | "content"
  | "docResponse"
  | "aiChat"
  | "signature"
  | "drawing"
  | "location";

/** signature / drawing 응답값: 양식 첨부로 올린 PNG 한 장 */
export type TFormImageAnswer = TFormFileAttachment & {
  /** signature: 서명한 시각 (ISO) */
  signedAt?: string;
};

/** location 응답값: 지도에서 고른 한 지점 */
export type TFormLocationAnswer = {
  lat: number;
  lng: number;
  /** 응답자가 적은 장소 이름 (선택) */
  label?: string;
};

export type TAltFormFieldPermission = "respondent" | "owner";

export type TDisplayConditionOperator =
  | "equals"
  | "notEquals"
  | "contains"
  | "isEmpty"
  | "isNotEmpty"
  | "before"
  | "after";

export type TDisplayCondition = {
  enabled: boolean;
  logic: "and" | "or";
  conditions: {
    fieldId: string;
    operator: TDisplayConditionOperator;
    value: any;
    /** 값이 보기 하나면 그 보기의 번호 */
    optionId?: string;
  }[];
};

export type TDuplicateCheck = {
  enabled: boolean;
  mode: "free" | "preRegistration";
  allowedCount: number;
};

export type TApprovalStepMode = "fixed" | "pick";

export type TApprovalApprover = {
  user: string;
  userId: string;
  userName: string;
};

export type TApprovalLineStepDef = {
  order: number;
  label: string;
  mode: TApprovalStepMode;
  /** mode === fixed 일 때 승인자 */
  approver?: TApprovalApprover;
};

export type TApprovalCirculationMode = "off" | "pick" | "fixed";

export type TApprovalCirculation = {
  mode: TApprovalCirculationMode;
  users: TApprovalApprover[];
};

export type TApprovalLine = {
  steps: TApprovalLineStepDef[];
  /** 결재와 별도. 제출 행 보기만 */
  circulation?: TApprovalCirculation;
};

export type TApprovalPersonGroupKind = "approver" | "circulation" | "both";

export type TApprovalPersonGroupMember = {
  label: string;
  user: TApprovalApprover;
};

/** 양식 스코프 결재·회람 그룹. 제출자가 불러오면 칸 값을 채움 */
export type TApprovalPersonGroup = {
  id: string;
  title: string;
  kind: TApprovalPersonGroupKind;
  members: TApprovalPersonGroupMember[];
};

/** 평가 모드 항목 채점 방식 (퀴즈 auto_exact는 퀴즈 전용) */
export type TGradingMethod =
  | "none"
  | "completion"
  | "manual_score"
  | "rubric";

export type TRubricLevel = {
  id: string;
  label: string;
  description?: string;
  points?: number;
};

export type TFormRubric = {
  id: string;
  title: string;
  levels: TRubricLevel[];
};

export type TAssessmentSettings = {
  revealOn: "finalized";
  /** 확정 후 학생에게 점수·항목 루브릭을 모두 공개 (고정) */
  finalEvaluation: {
    mode: "both";
  };
};

export type TAssessmentFieldRubricGrade = {
  levelId?: string;
  levelLabel?: string;
  score?: number;
  max?: number;
  comment?: string;
};

export type TAssessmentFieldGrade = {
  score?: number;
  max?: number;
  /** @deprecated 단일 루브릭 하위 호환 — byRubric 우선 */
  levelId?: string;
  levelLabel?: string;
  comment?: string;
  source: "completion" | "manual" | "rubric";
  /** 필드에 연결된 루브릭별 채점 */
  byRubric?: Record<string, TAssessmentFieldRubricGrade>;
  gradedBy?: { user: string; userId: string; userName: string };
  gradedAt?: string;
};

export type TAssessmentFinal = {
  status: "draft" | "finalized";
  score?: number;
  max?: number;
  levelId?: string;
  levelLabel?: string;
  comment?: string;
  finalizedBy?: { user: string; userId: string; userName: string };
  finalizedAt?: string;
};

export type TAssessmentData = {
  byField: Record<string, TAssessmentFieldGrade>;
  final: TAssessmentFinal;
};

/**
 * 「입금 계좌」. bank는 금융기관 코드 세 자리, amount는 원(없으면 정하지 않음).
 * 선택 문항에 붙으면 보기마다의 금액이 prices에 있다(optionId는 보기 번호).
 */
export type TDepositAccount = {
  bank: string;
  account: string;
  holder: string;
  amount?: number;
  prices?: { optionId: string; amount: number }[];
};

export type TAltFormField = {
  _id: string;
  label: string;
  type: TAltFormFieldType;
  permission: TAltFormFieldPermission;
  visibleToRespondent: boolean;
  required: boolean;
  options?: string[];
  /** options와 같은 순서의 보기 번호(altBoard/optionIds.ts) */
  optionIds?: string[];
  validation?: Record<string, any>;
  /** content: 읽기 전용 안내 / docResponse: 응답 템플릿 / aiChat: 챗봇 지침 */
  content?: string;
  /** content / docResponse / aiChat 참고 파일 (응답값·시트에 저장되지 않음) */
  attachments?: TFormFileAttachment[];
  /** content / docResponse / aiChat 참고 링크 (응답값·시트에 저장되지 않음) */
  links?: TFormDocLink[];
  deposit?: TDepositAccount;
  order: number;
  displayCondition?: TDisplayCondition;
  correctAnswer?: any;
  points?: number;
  gradingMethod?: TGradingMethod;
  /** @deprecated 단일 루브릭 — rubricIds 우선 */
  rubricId?: string;
  /** gradingMethod === rubric 일 때 사용할 양식 루브릭 id 목록 */
  rubricIds?: string[];
  duplicateCheck?: TDuplicateCheck;
  /** type === approval: 결재선 (양식에 저장, 복제·JSON과 함께 이동) */
  approvalLine?: TApprovalLine;
  /** type === circulation: 회람 (고정 또는 지정). 예전 양식은 approvalLine.circulation */
  circulation?: TApprovalCirculation;
};

export type TQuizSettings = {
  /** afterGrading: 직접 채점할 문항까지 모두 채점한 뒤 */
  scoreReveal: "immediately" | "afterGrading" | "afterDeadline" | "never";
  answerReveal: "immediately" | "afterDeadline" | "never";
  showWrongMarks: boolean;
  exam?: TQuizExamSettings;
};

export type TAltFormSettings = {
  /** 보낼 때 null이면 지운다 */
  openAt?: string | null;
  closeAt?: string | null;
  /** 제출한 응답 수정·삭제 허용. 복수 응답과 함께 쓰면 내 응답에서 건별로 적용 */
  allowResubmit: boolean;
  allowMultipleResponses?: boolean;
  /**
   * 필수 + 복수 응답일 때 목표 제출 횟수.
   * 내 제출 수 >= 이 값이면 제출완료(n/n).
   */
  requiredResponseCount?: number | null;
  /**
   * 필수 응답: 미제출 뱃지·활동 탭 카운트에 포함.
   * true일 때만 필수. 미설정·false는 선택(미제출 미표시).
   */
  requiredMode?: boolean;
  /**
   * 요일마다: 출제 요일 startTime부터 +endDayOffset일 endTime까지 (회차당 1회).
   * 전제: requiredMode + allowMultipleResponses + openAt + closeAt
   */
  weekdaySchedule?: {
    enabled: boolean;
    /** JS getDay: 0=일 … 6=토 */
    daysOfWeek: number[];
    /** HH:mm */
    startTime: string;
    /** HH:mm */
    endTime: string;
    /** 0=당일, 최대 14 */
    endDayOffset?: number;
  };
  quizMode?: boolean;
  quizSettings?: TQuizSettings;
  /** 평가 모드 (퀴즈와 상호 배타) */
  assessmentMode?: boolean;
  assessmentSettings?: TAssessmentSettings;
  directInputMode?: boolean;
  shareResponses?: boolean;
  /** 결재자를 고르는 범위. 없으면 보드에서 고른다 */
  approverRange?: "board" | "school";
  /** 이어 쓸 다음 활동. 보낼 때 null이면 지운다 */
  next?: TNextActivity | null;
  showOwnerFields?: boolean;
  showOwnResponse?: boolean;
  /** 이 활동의 AI 사용 범위. 정하지 않았으면 없다(저장할 때 null이면 지운다) */
  aiUse?: TAiUse | null;
};

export type TAiUse = {
  level: "free" | "part" | "none";
  /** 「일부」: 써도 되는 곳 */
  can?: TAiUsePlace[];
  /** 「일부」: 스스로 해야 하는 곳 */
  own?: string;
};
export type TAiUsePlace = "search" | "ideas" | "spelling" | "translate";

export type TActivityOutput = { content: string };

export type TAltForm = {
  _id: string;
  board: string;
  school: string;
  creator: string;
  creatorId: string;
  creatorName: string;
  title: string;
  description: string;
  /** 없으면 기존 양식. app이면 HTML 웹앱 활동 */
  kind?: "form" | "app";
  /** 목록 API 메타: 웹앱 상태 */
  appStatus?: "draft" | "open" | "closed";
  /** 목록 API 메타: 꺼지지 않은 외부 링크가 있는지 */
  appPublic?: boolean;
  fields: TAltFormField[];
  /** 양식 스코프 루브릭 (평가 모드) */
  rubrics?: TFormRubric[];
  /** 양식 스코프 결재·회람 그룹 */
  approvalGroups?: TApprovalPersonGroup[];
  settings: TAltFormSettings;
  /** 「출력」: 낸 응답을 문서 한 장으로 보이는 글(utils/activityOutput) */
  output?: TActivityOutput;
  /** 결재자 범위가 「학교」일 때 서버가 함께 주는 후보. 저장하지 않는다 */
  schoolApprovers?: { user: string; userId: string; userName: string }[];
  sheet: string;
  isActive: boolean;
  /** 비공개(true): 작성자만 목록·열람 / 공개(false) */
  isDraft?: boolean;
  /** 양식 멤버. 비어 있으면 보드 멤버를 따름 */
  members?: TBoardMembers;
  /** 양식 작성 권한(기록 전체). 비어 있으면 보드 writer를 따름 */
  writers?: TBoardMembers;
  createdAt: string;
  updatedAt: string;
  /** 목록 API 메타: 사용자별 상단 고정 */
  isFavorited?: boolean;
  /** 목록 API 메타: 응답 행 수 (_respondent 있는 행) */
  responseCount?: number;
  /** 목록 API 메타: 마지막 기록 열람 이후 신규 응답 수 (admin/writer) */
  unreadResponseCount?: number;
  /** 목록 API 메타: 제출완료 여부 (필수+복수면 목표 횟수 달성 시) */
  mySubmitted?: boolean;
  /** 목록 API 메타: 낸 응답이 반려돼 새로 낼 수 있음(한 번만 내는 활동). mySubmitted는 「한 번이라도 냄」이라 그대로 true다 */
  myRejected?: boolean;
  /** 카운터 정원이 찬 활동(#2625) */
  counterFull?: boolean;
  /** 목록 API 메타: 내 제출 건수 (초안 제외) */
  myResponseCount?: number;
  /** 목록 API 메타: 내 미제출 저장 건수 */
  myDraftCount?: number;
  /** 제출·할 일 대상인지. false면 미제출/할 일 숨김 (관리자·작성 권한만 있는 경우) */
  myRespondent?: boolean;
  /** 목록 API 메타: 요일마다 — 현재 회차 창 안 */
  inOccurrenceWindow?: boolean;
  /** 목록 API 메타: 요일마다 — 현재 회차 이미 제출 */
  submittedCurrentOccurrence?: boolean;
  /** 목록 API 메타: 할 일 마감 표시용 (회차 end 또는 closeAt) */
  occurrenceCloseAt?: string | null;
};

export type TAltFormFavorite = {
  _id: string;
  user: string;
  form: string;
  board: string;
  school: string;
  order: number;
  createdAt: string;
  updatedAt: string;
};
