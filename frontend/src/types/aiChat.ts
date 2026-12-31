export type TFormAiChatSummary = {
  sessionId: string;
  messageCount: number;
  studentMessageCount: number;
  lastMessagePreview?: string;
  lastMessageAt?: string;
};

export type TAIChatSession = {
  _id: string;
  board: string;
  form?: string;
  fieldId?: string;
  row?: string;
  student: string;
  studentId: string;
  studentName: string;
  isActive: boolean;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  messageCount: number;
  studentMessageCount?: number;
  /** 연결된 시트 행이 없거나 비활성 */
  responseDeleted?: boolean;
  /** 보관 기간이 지나 30일 안에 지워질 대화면 지워질 때 */
  expiresAt?: string;
  createdAt: string;
};

export type TAssessmentGradeChatPayload = {
  kind: "assessment-grade";
  byField?: Record<
    string,
    {
      comment?: string;
      byRubric?: Record<string, { comment: string }>;
    }
  >;
  final?: { comment?: string };
};

export type TAIChatAttachment = {
  kind: "text" | "image";
  name: string;
  key?: string;
  mimeType?: string;
  /** 조회 응답에서만 채움. 저장하지 않음 */
  previewUrl?: string;
};

export type TAIChatMessage = {
  _id: string;
  session: string;
  board: string;
  senderType: "student" | "ai" | "teacher";
  sender?: string;
  senderId?: string;
  senderName: string;
  senderProfile?: string;
  content: string;
  attachments?: TAIChatAttachment[];
  /** Alter Skill id (chat | syllabus-draft …) */
  skill?: string;
  payload?: TAssessmentGradeChatPayload | null;
  tokenUsage?: {
    promptTokens: number;
    candidatesTokens: number;
    totalTokens: number;
  };
  isDeleted: boolean;
  createdAt: string;
};
