// 새 멤버 구조
export type TMemberUser = {
  user: string;
  userId: string;
  userName: string;
  profile?: string;
  /** 서버 권한. 결재자 후보 계산에 사용한다. */
  auth?: "owner" | "admin" | "manager" | "member";
  /** 학기 등록 역할. 표시용이며 권한 저장에는 넣지 않음 */
  role?: "teacher" | "student" | "parent";
  /** 학기 등록 학년. 표시용 */
  grade?: string;
  /** 학기 등록 그룹. 표시용 */
  group?: string;
  schools?: {
    school?: string;
    schoolId?: string;
    schoolAuth?: "manager" | "member";
  }[];
};

export type TBoardMembers = {
  groups: {
    manager: boolean;
    teacher: boolean;
    student: boolean;
    parent?: boolean;
  };
  users: TMemberUser[];
};

// 하위호환용 - 기존 권한 구조
export type TBoardPermissionException = {
  user: string;
  userId: string;
  userName: string;
  isAllowed: boolean;
};

export type TBoardPermission = {
  manager: boolean;
  teacher: boolean;
  student: boolean;
  exceptions: TBoardPermissionException[];
};

export type TBoardContentViewMode = "table" | "blog";
export type TBoardListViewMode = "table" | "gallery";
export type TBoardType = "official" | "user";
export type TBoardMode = "alt";
export type TBoardScope = "school" | "season";
export type TAltBoardRole = "admin" | "writer" | "respondent";

export type TBoardNotificationEvents = {
  newPost: boolean;
  boardInvitation: boolean;
  altFormApprovalRequest: boolean;
  altFormApprovalResult: boolean;
  formDeadlineCalendar: boolean;
};

export type TBoard = {
  _id: string;
  school: string;
  schoolId: string;
  schoolName: string;
  /** school: 학교 전체 / season: 특정 시즌만 (기본 school) */
  scope?: TBoardScope;
  season?: string;
  seasonYear?: string;
  seasonTerm?: string;
  name: string;
  slug: string;
  description: string;
  creator?: string;
  creatorId?: string;
  creatorName?: string;
  members: TBoardMembers;
  writers: TBoardMembers;
  /** @deprecated 하위호환용 */
  permissionWrite?: TBoardPermission;
  /** @deprecated 하위호환용 */
  permissionRead?: TBoardPermission;
  /** @deprecated 하위호환용 */
  permissionComment?: TBoardPermission;
  isDefault: boolean;
  isActive: boolean;
  order: number;
  postCount: number;
  contentViewMode: TBoardContentViewMode;
  boardType: TBoardType;
  coverImage?: string;
  coverColor?: string;
  /** 메시지 목록의 보드 채팅 아이콘 (비우면 표지 이미지·첫 글자로 자동) */
  chatIcon?: string;
  isFavorited?: boolean;
  // Alt Board 확장 필드
  boardMode: TBoardMode;
  syllabus?: string;
  /** 수업 연결 보드일 때 서버가 내려주는 수업 요약·경로 */
  syllabusMeta?: {
    _id: string;
    classTitle: string;
    /** 현재 사용자 기준 수업 상세 경로 (없으면 null) */
    coursePath?: string | null;
    /** 학습계획서 시즌 (목록 시즌 필터용) */
    season?: string | null;
    year?: string | null;
    term?: string | null;
  };
  altBoardRole?: Record<string, TAltBoardRole>;
  /** 서버에서 권한을 해석한 결재·회람 후보 */
  approvalCandidates?: TMemberUser[];
  circulationCandidates?: TMemberUser[];
  notificationEvents?: TBoardNotificationEvents;
  chatEnabled?: boolean;
  /** 학부모에게 멤버 명단 보이기. 꺼져 있으면 학부모에게는 교직원만 온다 */
  parentsSeeMembers?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TBoardLinkFilter = "" | "syllabus" | "general";

export type TBoardFavorite = {
  _id: string;
  user: string;
  board: string;
  school: string;
  order: number;
  createdAt: string;
  updatedAt: string;
};
