import i18n from "i18n";
import { SUPPORTED_LOCALES } from "i18n/locale";
import type { TGoalDisplay } from "./goals";

export type TSchoolFormArchiveField = {
  label: string;
  type: "input" | "input-number" | "select" | "file" | "file-image";
  options?: string[];
  runningTotal?: boolean;
  total?: boolean;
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

export type TAcademyFeatures = {
  chatEnabled: boolean;
  boardEnabled: boolean;
  aiEnabled: boolean;
  sitePublishEnabled?: boolean;
  emailNotifyEnabled?: boolean;
  alterSchedulesEnabled?: boolean;
  alterEventTriggersEnabled?: boolean;
  alterMcpEnabled?: boolean;
  alterStudentModeEnabled?: boolean;
  /** 게시글·양식 안내문을 예전 보기로 그린다 (소유자 스위치) */
  legacyDocumentViewer?: boolean;
  /** 언어 전환 스위치. 꺼져 있으면 화면은 한국어로만 나온다 (소유자 스위치) */
  i18nEnabled?: boolean;
  /** 사용자가 언어를 고르지 않았을 때 쓰는 학원 기본 언어 */
  defaultLocale?: "ko" | "en";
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
    exceptions?: TSchoolAiPermissionException[];
  };
  skills: Partial<Record<TAlterSkillId, TSchoolAiSkillConfig>>;
};

export type TSchool = {
  _id: string;
  school: string;
  schoolId: string;
  schoolName: string;
  formArchive: TSchoolFormArchive;
  deletedFormArchive?: TDeletedSchoolFormArchive;
  links: {
    url: string;
    title: string;
  }[];
  chatEnabled?: boolean;
  boardEnabled?: boolean;
  aiEnabled?: boolean;
  goalsEnabled?: boolean;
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
 * 표(tableV2)의 고르기 칸은 글자만 주고받으므로, 받은 이름은 authKeyOfLabel로 값으로 되돌린다
 * (어느 언어의 이름이든 받는다 — 그리는 사이에 화면 언어가 바뀌어도 값을 잃지 않는다).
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

const authKeyOfLabel = <K extends TAuthValue>(values: readonly K[], text: string): K | undefined =>
  values.find((value) => SUPPORTED_LOCALES.some((lng) => i18n.t(AUTH_LABEL_KEYS[value], { lng }) === text));

export const AUTH_TEACHER_VALUES: readonly TAuthTeacher[] = ["undefined", "viewAndEditStudents", "viewAndEditMyStudents", "viewStudents", "viewMyStudents"];
export const AUTH_STUDENT_VALUES: readonly TAuthStudent[] = ["undefined", "view", "viewAndEdit"];
export const AUTH_MANAGER_VALUES: readonly TAuthManager[] = ["undefined", "viewAndEdit"];
export const AUTH_PARENT_VALUES: readonly TAuthParent[] = ["undefined", "view"];

/** 고르기 칸에 넣을 이름 목록(지금 화면 언어) */
export const authOptionLabels = (values: readonly TAuthValue[]): string[] => values.map(authLabel);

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

export const getAuthTeacherText = (value: TAuthTeacher) => authLabel(value);
export const getAuthTeacher = (text: string) =>
  text === "" ? undefined : authKeyOfLabel(AUTH_TEACHER_VALUES, text) ?? "undefined";

export const getAuthStudentText = (value: TAuthStudent) => authLabel(value);
export const getAuthStudent = (text: string) =>
  text === "" ? undefined : authKeyOfLabel(AUTH_STUDENT_VALUES, text) ?? "undefined";

export const getAuthManagerText = (value: TAuthManager) => authLabel(value);
export const getAuthManager = (text: string) =>
  text === "" ? undefined : authKeyOfLabel(AUTH_MANAGER_VALUES, text) ?? "undefined";

export const getAuthParentText = (value?: TAuthParent) => authLabel(value);
export const getAuthParent = (text: string): TAuthParent => authKeyOfLabel(AUTH_PARENT_VALUES, text) ?? "undefined";
