import i18n from "i18n";
import type { TGoalDisplay } from "./goals";

export type TSchoolFormArchiveField = {
  label: string;
  type: "input" | "input-number" | "select" | "file" | "file-image";
  options?: string[];
  runningTotal?: boolean;
  total?: boolean;
  /** 글 칸(input)의 최대 바이트(UTF-8). 없으면 막지 않는다 */
  maxBytes?: number;
};

export type TAuthTeacher =
  | "undefined"
  | "viewAndEditStudents"
  | "viewAndEditMyStudents"
  | "viewStudents"
  | "viewMyStudents";

export type TAuthStudent = "undefined" | "view" | "viewAndEdit";

export type TAuthManager = "undefined" | "viewAndEdit";

/** 학부모는 자녀의 기록을 보기만 한다 */
export type TAuthParent = "undefined" | "view";

export type TSchoolFormArchiveItem = {
  label: string;
  dataType: "array" | "object";
  fields: TSchoolFormArchiveField[];
  authTeacher: TAuthTeacher;
  authStudent: TAuthStudent;
  authParent?: TAuthParent;
  authManager: TAuthManager;
  /** AI에 보내지 않는 항목. 값이 없으면 보낸다 */
  keepFromAi?: boolean;
};

export type TSchoolFormArchive = TSchoolFormArchiveItem[];

export type TDeletedSchoolFormArchiveItem = TSchoolFormArchiveItem & {
  deletedAt: string;
};

export type TDeletedSchoolFormArchive = TDeletedSchoolFormArchiveItem[];

export type TBoardNotificationEventsSchool = {
  newPost: boolean;
  boardInvitation: boolean;
  altFormApprovalRequest: boolean;
  altFormApprovalResult: boolean;
  formDeadlineCalendar: boolean;
};

/** 보드가 아닌 학교 전체 알림. 값이 없으면 켜짐 */
export type TSchoolNotificationEvents = {
  classInvitation: boolean;
  classCancellation: boolean;
  classApproval: boolean;
  classApprovalCancel: boolean;
  /** 문서 발급 신청의 결재 요청·결과 */
  docApproval: boolean;
  /** 학교 일정에서 「학교 전체 알림」으로 가는 것 */
  schoolEvent: boolean;
  /** 활동을 안 낸 사람에게 보내는 것 */
  formReminder: boolean;
  /** 활동 마감과 제출 요청 결과를 교사에게 */
  formDeadline: boolean;
};

/** 학교 전체 알림 두 묶음(저장 응답) */
export type TSchoolNotificationGroups = {
  notificationEvents: TSchoolNotificationEvents;
  boardNotificationEvents: TBoardNotificationEventsSchool;
};

/** 바꿀 칸만 담은 저장 요청 */
export type TSchoolNotificationPatch = {
  [Group in keyof TSchoolNotificationGroups]?: Partial<TSchoolNotificationGroups[Group]>;
};

/** 학교마다 켜고 끄는 기능(저장 응답). 저장할 때는 바꿀 칸만 보낸다 */
export type TSchoolFeatureFlags = {
  chatEnabled: boolean;
  boardEnabled: boolean;
  aiEnabled: boolean;
  goalsEnabled: boolean;
  shareEnabled?: boolean;
  guestSubmitEnabled?: boolean;
  parentCoursesEnabled?: boolean;
};

export type TAcademyFeatures = {
  chatEnabled: boolean;
  boardEnabled: boolean;
  aiEnabled: boolean;
  emailNotifyEnabled?: boolean;
  /** 에이전트 모드. 저장하지 않은 학원은 켜져 있다 (소유자·아카데미 관리자 스위치) */
  alterAgentEnabled?: boolean;
  alterSchedulesEnabled?: boolean;
  alterEventTriggersEnabled?: boolean;
  alterMcpEnabled?: boolean;
  alterStudentModeEnabled?: boolean;
  /** 테스트용 AI를 쓰는 학원: 학생에게 AI가 모두 닫힌다 */
  studentAiClosed?: boolean;
  /** 게시글·양식 안내문을 예전 보기로 그린다 (소유자 스위치) */
  legacyDocumentViewer?: boolean;
  /** 자료 드라이브(폴더·업로드) (소유자 스위치). 처음에는 꺼져 있다 */
  driveEnabled?: boolean;
  /** Alter가 그림을 그릴 수 있는가(소유자 스위치와 AI 요금제) */
  imageGenEnabled?: boolean;
  /** 언어 전환 스위치. 꺼져 있으면 화면은 한국어로만 나온다 (소유자 스위치) */
  i18nEnabled?: boolean;
  /** 사용자가 언어를 고르지 않았을 때 쓰는 학원 기본 언어 */
  defaultLocale?: "ko" | "en";
  /** 학교 시간대(IANA 이름). 학원이 저장했을 때만 온다 (i18n/schoolTime.ts) */
  timezone?: string;
};

export type TAlterSkillId =
  | "chat"
  | "syllabus-draft"
  | "evaluation-draft"
  | "archive-draft"
  | "document-draft"
  | "document-review"
  | "form-response-draft"
  | "activity-draft"
  | "form-draft"
  | "deck-draft"
  | "sheet-draft"
  | "site-draft"
  | "image-draft"
  | "assessment-grade"
  | "search"
  | "agent";

export type TAiLibraryKind = "instruction" | "learning";

export type TAiLibraryVisibility = "school" | "shared" | "personal";

export type TAiLibraryItem = {
  _id: string;
  school: string;
  kind: TAiLibraryKind;
  visibility?: TAiLibraryVisibility;
  owner?: string;
  ownerId?: string;
  ownerName?: string;
  title: string;
  content: string;
  fileName?: string;
  fileKey?: string;
  fileSize?: number;
  mimeType?: string;
  skillTags?: TAlterSkillId[];
  createdAt?: string;
  updatedAt?: string;
};

export type TSchoolAiSkillConfig = {
  instructions?: string;
  libraryItemIds?: string[];
  exampleSyllabusIds?: string[];
};

export type TSchoolAiPermissionException = {
  user: string;
  userId: string;
  userName: string;
  isAllowed: boolean;
};

export type TSchoolAiConfig = {
  permission: {
    teacher: boolean;
    student: boolean;
    /** 학기에 등록되지 않은 구성원. 활성 학기가 없는 학교에서만 쓴다 */
    member?: boolean;
    /** 학생의 활동 챗봇. 값이 없는 학교는 켜진 것이다 */
    formChat?: boolean;
    exceptions?: TSchoolAiPermissionException[];
  };
  skills: Partial<Record<TAlterSkillId, TSchoolAiSkillConfig>>;
  /** 학교 AI 탭이 권한을 정하는지. 학교를 관리하지 않는 사람에게는 서버가 셈해 보낸다(services/schoolView.js) */
  setBySchool?: boolean;
  /** AI 대화 보관 기간. 없으면 기한 없이 둔다 */
  retention?: Partial<Record<TAiChatKind, { months: number; since: string }>>;
};

export type TAiChatKind = "alter" | "formChat";
/** deletes: 이 서버가 기간이 지난 대화를 지우는지. soon: 30일 안에 지워질 대화 수 */
export type TAiRetentionInfo = { deletes: boolean; soon: Record<TAiChatKind, number> };

export type TSchool = {
  _id: string;
  school: string;
  schoolId: string;
  schoolName: string;
  /** 로고 주소. 없으면 이름 두 글자를 보인다 (components/schoolMark) */
  logo?: string;
  formArchive: TSchoolFormArchive;
  deletedFormArchive?: TDeletedSchoolFormArchive;
  links: {
    url: string;
    title: string;
  }[];
  chatEnabled?: boolean;
  boardEnabled?: boolean;
  aiEnabled?: boolean;
  /** 이 학교에 등록된 학기가 없는 내가 Alter를 열 수 있으면 그 역할, 아니면 빈 글(서버 services/schoolRole.js) */
  aiRoleWithoutSeason?: "teacher" | "member" | "";
  goalsEnabled?: boolean;
  /** 보드 문서와 드라이브 파일의 외부 공유 링크. 처음에는 꺼져 있다 */
  shareEnabled?: boolean;
  /** 활동을 계정 없이 내는 링크. 처음에는 꺼져 있다 */
  guestSubmitEnabled?: boolean;
  /** 학부모에게 여는 화면. 값이 없으면 열림 */
  parentAccess?: { courses?: boolean };
  boardCreationPermission?: {
    teacher: boolean;
    student: boolean;
  };
  boardNotificationEvents?: TBoardNotificationEventsSchool;
  notificationEvents?: Partial<TSchoolNotificationEvents>;
  academyFeatures?: TAcademyFeatures;
  goalDisplay?: TGoalDisplay;
  aiConfig?: TSchoolAiConfig;
};

/**
 * 권한 값(저장되는 키)과 화면 이름. 이름은 그릴 때 화면 언어의 사전에서 찾는다.
 * 표(tableV2)의 고르기 칸에는 authOptions로 값과 이름을 따로 주고, 줄에는 값만 담는다.
 */
const AUTH_LABEL_KEYS = {
  undefined: "common:perm.unset",
  view: "common:perm.view",
  viewAndEdit: "common:perm.viewAndEdit",
  viewAndEditStudents: "common:perm.viewAndEditStudents",
  viewAndEditMyStudents: "common:perm.viewAndEditMyStudents",
  viewStudents: "common:perm.viewStudents",
  viewMyStudents: "common:perm.viewMyStudents",
} as const;
type TAuthValue = keyof typeof AUTH_LABEL_KEYS;

const authLabel = (value?: string): string =>
  i18n.t(AUTH_LABEL_KEYS[(value && value in AUTH_LABEL_KEYS ? value : "undefined") as TAuthValue]);

export const AUTH_TEACHER_VALUES: readonly TAuthTeacher[] = ["undefined", "viewAndEditStudents", "viewAndEditMyStudents", "viewStudents", "viewMyStudents"];
export const AUTH_STUDENT_VALUES: readonly TAuthStudent[] = ["undefined", "view", "viewAndEdit"];
export const AUTH_MANAGER_VALUES: readonly TAuthManager[] = ["undefined", "viewAndEdit"];
export const AUTH_PARENT_VALUES: readonly TAuthParent[] = ["undefined", "view"];

/** 고르기 칸에 넣을 선택지: 값(저장되는 키)과 지금 화면 언어의 이름 */
export const authOptions = (values: readonly TAuthValue[]): { value: string; label: string }[] =>
  values.map((value) => ({ value, label: authLabel(value) }));

/** 받은 값이 그 권한의 값이면 그대로, 아니면(빈 칸·없는 값) "undefined"(미설정) */
export const authValueOf = <K extends TAuthValue>(values: readonly K[], value?: string): K | "undefined" =>
  values.find((v) => v === value) ?? "undefined";

/**
 * 교사 권한 값의 뜻: 범위(all 그 학기 학생 전부, mine 담임·부담임 학생)와 쓰기 여부.
 * 백엔드 utils/archiveAccessLevels.js와 같은 표다. 권한 값을 문자열로 직접 비교하지 말고 이 함수를 쓴다.
 */
const TEACHER_ARCHIVE_ACCESS: Record<
  Exclude<TAuthTeacher, "undefined">,
  { scope: "all" | "mine"; canEdit: boolean }
> = {
  viewAndEditStudents: { scope: "all", canEdit: true },
  viewAndEditMyStudents: { scope: "mine", canEdit: true },
  viewStudents: { scope: "all", canEdit: false },
  viewMyStudents: { scope: "mine", canEdit: false },
};

export const teacherArchiveAccess = (
  authTeacher?: string
): { scope: "all" | "mine" | ""; canEdit: boolean } =>
  (authTeacher &&
    Object.prototype.hasOwnProperty.call(TEACHER_ARCHIVE_ACCESS, authTeacher) &&
    TEACHER_ARCHIVE_ACCESS[authTeacher as keyof typeof TEACHER_ARCHIVE_ACCESS]) || {
    scope: "",
    canEdit: false,
  };
