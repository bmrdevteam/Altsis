import i18n from "i18n";
import { displayTimeZone } from "i18n/schoolTime";
import { TChatMessage, TChatParticipant } from "types/chat";

export const PRESET_REACTION_EMOJIS = [
  "✅",
  "🙏",
  "👍",
  "😄",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🎉",
] as const;

export const QUOTE_PREVIEW_MAX = 80;

/** 지운 글이 방의 마지막 글이면 서버가 방 목록 미리보기에 써 두는 글(backend controllers/chats.js·boardChats.js) */
const DELETED_PREVIEW = "삭제된 메시지";

/** 그림·파일을 보낸 글이 마지막이면 서버가 미리보기에 써 두는 글(같은 두 컨트롤러와 services/boardChatMessageEdit.js) */
const IMAGE_PREVIEW = "[이미지]";
const FILE_PREVIEW = "[파일]";

/**
 * 채팅방 목록의 마지막 글 미리보기. 저장 값은 그대로 두고 그릴 때만 본다:
 * 지운 글 표시는 대화 안과 같은 사전의 글로. 그림·파일(「[이미지]」「[파일] 이름」)은 한국어 화면이면 저장된 글 그대로, 다른 언어는 사전의 글로.
 * 답장은 인용을 떼고 답장 글을 보인다(서버도 떼고 저장하지만 전에 저장한 방에는 남아 있다).
 */
export function shownLastMessage(content?: string | null): string {
  const saved = String(content ?? "");
  const text = splitQuoteContent(saved).body.trim() || saved;
  if (text === DELETED_PREVIEW) return i18n.t("common:msgr.deleted");
  if ((i18n.language || "ko").startsWith("ko")) return text;
  if (text === IMAGE_PREVIEW) return i18n.t("common:msgr.previewImage");
  if (text === FILE_PREVIEW) return i18n.t("common:msgr.previewFileOnly");
  if (text.startsWith(`${FILE_PREVIEW} `)) return i18n.t("common:msgr.previewFile", { name: text.slice(FILE_PREVIEW.length + 1) });
  return text;
}

export type TReactionUser = {
  user: string;
  userId: string;
  userName: string;
};

export type TChatReaction = {
  emoji: string;
  users: TReactionUser[];
};

export function canQuoteOrReact(message: {
  isDeleted?: boolean;
  messageType?: string;
}): boolean {
  return !message.isDeleted && message.messageType !== "system";
}

export function formatQuotePreview(message: {
  messageType?: string;
  content?: string;
  attachment?: { fileName?: string };
}): string {
  if (message.messageType === "image") return "[이미지]";
  if (message.messageType === "file") {
    const name = message.attachment?.fileName?.trim();
    return name ? `[파일] ${name}` : "[파일]";
  }
  // 답장에 답장하면 안의 인용이 아니라 답장 글을 인용한다: 「> 」로 시작하는 인용 줄을 모두 건너뛴다(#2585).
  const { body } = splitQuoteContent(String(message.content || "").replace(/\r\n/g, "\n"));
  const first = body.split("\n").find((line) => line.trim()) || "";
  const stripped = first.trim();
  if (stripped.length <= QUOTE_PREVIEW_MAX) return stripped;
  // 자른 자리가 주소 가운데면 그 주소는 빼고 자른다(잘린 주소가 깨진 링크가 됐다).
  const cut = stripped.slice(0, QUOTE_PREVIEW_MAX).replace(/https?:\/\/\S*$/, "").trimEnd();
  return `${cut}…`;
}

export function formatQuoteTime(createdAt?: string | Date): string {
  if (!createdAt) return "";
  const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "";
  // 인용 줄(「> 이름[시각] : …」)에 담겨 글 내용으로 저장되니, 어느 언어 화면에서 봐도 같은 24시간 글(「15:05」)로 적는다
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: displayTimeZone(),
  });
}

export function formatQuotePrefix(
  senderName: string,
  message: {
    messageType?: string;
    content?: string;
    attachment?: { fileName?: string };
  },
  createdAt?: string | Date
): string {
  const name = (senderName || "").trim() || "알 수 없음";
  const time = formatQuoteTime(createdAt);
  const who = time ? `${name}[${time}]` : name;
  return `> ${who} : ${formatQuotePreview(message)}\n\n`;
}

export function splitQuoteContent(content: string): {
  quote: string | null;
  body: string;
} {
  if (!content) return { quote: null, body: "" };
  const lines = content.split("\n");
  const quoteLines: string[] = [];
  let i = 0;
  while (i < lines.length && lines[i].startsWith("> ")) {
    quoteLines.push(lines[i].slice(2));
    i += 1;
  }
  if (i < lines.length && lines[i].trim() === "") i += 1;
  const body = lines.slice(i).join("\n");
  if (quoteLines.length === 0) return { quote: null, body: content };
  return { quote: quoteLines.join("\n"), body };
}

export function toggleReactionLocal(
  reactions: TChatReaction[] | undefined,
  emoji: string,
  actor: TReactionUser
): TChatReaction[] {
  const list = (reactions || []).map((group) => ({
    ...group,
    users: [...group.users],
  }));
  const idx = list.findIndex((group) => group.emoji === emoji);
  if (idx === -1) {
    return [...list, { emoji, users: [actor] }];
  }
  const had = list[idx].users.some((user) => user.user === actor.user);
  if (had) {
    const users = list[idx].users.filter((user) => user.user !== actor.user);
    if (users.length === 0) {
      return list.filter((_, i) => i !== idx);
    }
    list[idx] = { ...list[idx], users };
    return list;
  }
  list[idx] = { ...list[idx], users: [...list[idx].users, actor] };
  return list;
}

export function countUnreadForMessage(
  message: { sender: string; createdAt: string },
  participants: Array<{ user: string; lastReadAt?: string }>
): number {
  if (!message?.createdAt || !Array.isArray(participants)) return 0;
  const created = new Date(message.createdAt).getTime();
  if (Number.isNaN(created)) return 0;
  return participants.filter((participant) => {
    if (participant.user === message.sender) return false;
    if (!participant.lastReadAt) return true;
    const readAt = new Date(participant.lastReadAt).getTime();
    if (Number.isNaN(readAt)) return true;
    return readAt < created;
  }).length;
}

export function applyParticipantReadAt(
  participants: TChatParticipant[],
  userId: string,
  lastReadAt: string,
  user?: string // 학부모 화면의 참여자에는 아이디가 없어 번호로 찾는다
): TChatParticipant[] {
  return participants.map((participant) =>
    participant.userId === userId || (!!user && participant.user === user)
      ? { ...participant, lastReadAt }
      : participant
  );
}

export function applyMessageReactions(
  messages: TChatMessage[],
  messageId: string,
  reactions: TChatReaction[]
): TChatMessage[] {
  return messages.map((message) =>
    message._id === messageId ? { ...message, reactions } : message
  );
}

/** 다른 사람이 고친 메시지 본문을 목록에 반영한다 */
export function applyMessageEdit(
  messages: TChatMessage[],
  messageId: string,
  content: string,
  editedAt?: string
): TChatMessage[] {
  return messages.map((message) =>
    message._id === messageId
      ? { ...message, content, isEdited: true, editedAt }
      : message
  );
}
