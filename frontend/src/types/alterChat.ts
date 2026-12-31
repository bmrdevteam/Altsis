export type TAlterConversation = {
  _id: string;
  title: string;
  /** 사용자가 직접 이름을 바꾼 경우 */
  titleCustom?: boolean;
  school?: string;
  season?: string;
  /** 최근 사용 학기 표시용 (예: 2026학년도 1쿼터) */
  seasonLabel?: string;
  pageType?: string;
  contextLabel?: string;
  syllabusId?: string;
  lastSkill?: string;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  /** 목록 검색에서 본문이 걸렸으면 그 줄(#746) */
  matchPreview?: string;
  messageCount?: number;
  /** 보관 기간이 지나 30일 안에 지워질 대화면 지워질 때 */
  expiresAt?: string;
  status?: "idle" | "working" | "error";
  createdAt?: string;
  updatedAt?: string;
};

export type TAlterStoredMessage = {
  _id: string;
  conversation: string;
  role: "user" | "assistant";
  content: string;
  skill?: string;
  review?: any;
  draft?: any;
  links?: Array<{ kind: "page" | "guide"; title: string; path: string }>;
  tokenUsage?: {
    promptTokens?: number;
    candidatesTokens?: number;
    totalTokens?: number;
  };
  createdAt?: string;
};
