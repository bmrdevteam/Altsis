const KEY = "altsis.alterActiveConversation";

export type StoredActiveConversation = {
  userId: string;
  schoolId: string;
  conversationId: string | null;
};

const keyFor = (userId: string, schoolId: string) => `${KEY}:${userId}:${schoolId}`;

const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const readActiveConversation = (
  userId: string,
  schoolId: string
): StoredActiveConversation | null => {
  const box = storage();
  if (!box || !userId || !schoolId) return null;
  try {
    // 학교마다 따로 기억한다. 예전에는 한 칸에 마지막 학교 것만 남아, 두 학교를 오가면
    // 한쪽 대화가 이어지고 다른 쪽은 새 대화로 열렸다(#707). 예전 칸도 그 학교 것이면 읽는다.
    const raw = box.getItem(keyFor(userId, schoolId)) || box.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredActiveConversation>;
    if (parsed.userId !== userId || parsed.schoolId !== schoolId) return null;
    const id = String(parsed.conversationId || "").trim();
    return {
      userId,
      schoolId,
      conversationId: id || null,
    };
  } catch {
    return null;
  }
};

export const writeActiveConversation = (
  userId: string,
  schoolId: string,
  conversationId: string | null
) => {
  const box = storage();
  if (!box || !userId || !schoolId) return;
  const id = String(conversationId || "").trim();
  const row: StoredActiveConversation = {
    userId,
    schoolId,
    conversationId: id || null,
  };
  box.setItem(keyFor(userId, schoolId), JSON.stringify(row));
};

/**
 * A stored row wins, including an explicit empty id (the user started a new chat).
 * No stored row falls back to the server's last active conversation.
 */
export const chooseConversationToRestore = (
  stored: StoredActiveConversation | null,
  serverId?: string | null
) => {
  if (stored) return stored.conversationId;
  const id = String(serverId || "").trim();
  return id || null;
};

/** 대화를 연 결과. missing은 지워졌거나 내 것이 아닌 대화(404), failed는 그 밖의 실패. */
export type ConversationOpenResult = "opened" | "missing" | "failed";

/**
 * 패널을 열 때 기억해 둔 대화를 되살리지 못한 뒤, 그 기억을 지울지 정한다.
 * 지워진 대화이고 대신 열린 대화도 없을 때만 지운다. 잠깐의 통신 실패로는 지우지 않는다.
 */
export const shouldForgetStoredConversation = (
  first: ConversationOpenResult,
  fallback: ConversationOpenResult | null
) => first === "missing" && fallback !== "opened";

/** 대화를 열지 못했을 때 보일 문구. 지워졌거나 내 것이 아닌 대화(404)는 따로 알린다. */
export const conversationOpenError = (status: number) =>
  status === 404
    ? "지워졌거나 찾을 수 없는 대화입니다. 새 대화를 시작하거나 목록에서 다른 대화를 골라 주세요."
    : "대화를 불러오지 못했습니다.";
