/**
 * 실패한 턴의 대화를 이어 쓴다(#746 5차 재검증: 실패 뒤 「다시 시도」할 때마다 같은 요청의 대화가 목록에 하나씩 늘었다).
 * 서버는 첫 턴에서 대화를 먼저 만들고, 오류로 끝나도 그 대화 id를 오류와 함께 보낸다.
 * 화면이 그 id를 버리면 다시 시도가 대화 없이 나가 서버가 새 대화를 또 만든다.
 * 연결이 끊긴 경우(서버 오류가 아님)는 따로 서버가 답을 끝냈는지 기다리며 같은 id를 쓴다.
 */
export const failedTurnConversationId = (err: unknown): string | null => {
  const e = err as { serverError?: boolean; conversationId?: unknown } | null;
  if (!e?.serverError) return null;
  const id = typeof e.conversationId === "string" ? e.conversationId.trim() : "";
  return id || null;
};
