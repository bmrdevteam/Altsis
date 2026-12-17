export type TChatParticipant = {
  user: string;
  userId: string;
  userName: string;
  profile?: string;
  joinedAt: string;
  lastReadAt?: string;
  isPinned?: boolean;
  isArchived?: boolean;
};

export type TLastMessage = {
  content: string;
  sender: string;
  senderName: string;
  sentAt: string;
};

export type TChatRoomSettings = {
  allowInvites?: boolean;
  allowChat?: boolean;
};

export type TChatRoomNotice = {
  message: string;
  content: string;
  messageType?: TChatMessage["messageType"];
  senderName?: string;
  sentAt?: string;
  pinnedBy?: string;
  pinnedByName?: string;
  pinnedAt?: string;
};

export type TChatRoom = {
  _id: string;
  type: "direct" | "group" | "board";
  name?: string;
  description?: string;
  isGeneral?: boolean;
  isPrivate?: boolean;
  board?: string;
  boardName?: string;
  /** 보드 채팅 아이콘 재료: 보드 표지 색·이미지와 설정에서 고른 아이콘 */
  boardCoverColor?: string;
  boardCoverImage?: string;
  boardChatIcon?: string;
  /** 수업 연결 보드면 수업 상세 경로 (예: /courses/mentoring/:id) */
  coursePath?: string | null;
  creator?: string;
  creatorId?: string;
  creatorName?: string;
  participants: TChatParticipant[];
  lastMessage?: TLastMessage;
  isActive: boolean;
  settings?: TChatRoomSettings;
  unreadCount?: number;
  isPinned?: boolean;
  isArchived?: boolean;
  /** 내가 이 방 알림을 껐는지 (보드 채팅) */
  isMuted?: boolean;
  /** 방 위에 고정한 공지 (보드 채팅) */
  notice?: TChatRoomNotice | null;
  createdAt: string;
  updatedAt: string;
};

export type TChatMessage = {
  _id: string;
  room: string;
  sender: string;
  senderId: string;
  senderName: string;
  senderProfile?: string;
  content: string;
  messageType: "text" | "image" | "file" | "system";
  attachment?: {
    url: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    key?: string;
  };
  readBy: { user: string; readAt: string }[];
  reactions?: {
    emoji: string;
    users: { user: string; userId: string; userName: string }[];
  }[];
  isDeleted: boolean;
  /** 보낸 뒤 본문을 고쳤는지 */
  isEdited?: boolean;
  editedAt?: string;
  /** 스레드 답글이면 원글 id (보드 채팅) */
  threadParent?: string | null;
  /** 원글: 스레드 답글 수 */
  threadReplyCount?: number;
  /** 원글: 마지막 스레드 답글 시각 */
  threadLastReplyAt?: string;
  /** 원글: 답글 단 사람 id (최근 순, 몇 명만) */
  threadRepliers?: string[];
  createdAt: string;
  updatedAt: string;
};

export type TChatUser = {
  _id: string;
  userId: string;
  userName: string;
  profile?: string;
  schools?: { school: string; schoolId: string; schoolName: string }[];
};

export type TChatFile = {
  _id: string;
  user: string;
  userId: string;
  room: string;
  message?: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  key: string;
  url: string;
  fileType: "image" | "file";
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TChatAttachment = {
  url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  key?: string;
};
