import { TBoardMembers } from "./board";
import { TSurvey } from "./survey";

export type TPostType = "general" | "survey";

export type TPostAttachmentType = "file" | "link" | "youtube" | "htmlEmbed";

export type TPostAttachment = {
  type?: TPostAttachmentType;
  url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  key?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  youtubeVideoId?: string;
  htmlContent?: string;
  embedType?: "code" | "url";
};

/** @deprecated 하위호환용 */
export type TPostTargetUser = {
  user: string;
  userId: string;
  userName: string;
};

/** @deprecated 하위호환용 */
export type TPostTargetAudience = {
  type: "all" | "manager" | "teacher" | "student" | "custom";
  users?: TPostTargetUser[];
  grade?: number;
};

/** 시트처럼 파일이 원본인 글. key는 첨부에 있는 원본 파일이고, content에는 거기서 뽑은 글이 들어 있다. */
export type TPostSource = { mode: string; key: string };

export type TPost = {
  _id: string;
  board: string;
  author: string;
  authorId: string;
  authorName: string;
  authorProfile?: string;
  title: string;
  content: string;
  postType: TPostType;
  category?: string;
  isPinned: boolean;
  isActive: boolean;
  /** 비공개(true): 작성자만 열람 / 공개(false) */
  isDraft?: boolean;
  /** 목록용: 현재 사용자 기준 안 읽음 (작성자·비공개 제외) */
  isUnread?: boolean;
  viewCount: number;
  attachments: TPostAttachment[];
  docSource?: TPostSource;
  permissionRead?: TBoardMembers;
  /** @deprecated 하위호환용 */
  targetAudience?: TPostTargetAudience;
  surveys: TSurvey[];
  createdAt: string;
  updatedAt: string;
  /** 제목·본문이 저장될 때마다 1씩 올라감(동시 수정 감지). 예전 글은 없음 = 0 */
  revision?: number;
  /** 마지막으로 제목·본문을 저장한 사람 */
  lastEditorName?: string;
  _mergeApplied?: boolean;
  _mergeFields?: { label: string; type: string }[];
  _mergeStripped?: boolean;
  _mergeTruncated?: boolean;
};

/** UPost로 보내는 값 */
export type TPostUpdateData = {
  title?: string;
  content?: string;
  category?: string;
  attachments?: TPostAttachment[];
  docSource?: TPostSource | null;
  permissionRead?: TBoardMembers | null;
  surveys?: TSurvey[];
  isDraft?: boolean;
  /** 편집을 시작할 때 불러온 revision. 그사이 다른 저장이 있으면 409 POST_CONFLICT */
  baseRevision?: number;
  /** 충돌을 알고도 덮어쓸 때 true */
  force?: boolean;
};
