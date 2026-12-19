/** 「내 AI에 맡기기」(Alter 요청함) 단추에 쓰는 값. 화면 코드 없이 메시지 변환(chatMessage.ts)이 같이 쓴다. */
export type TAlterHandoff = { kind: string; messageId?: string; requestId?: string };

/** 저장된 메시지(handoff 칸)나 턴 응답에서 단추에 쓸 값. 메시지 id가 없으면 단추를 그리지 않는다. */
export const handoffOf = (raw: any, messageId?: string): TAlterHandoff | null => {
  if (!raw || typeof raw !== "object" || typeof raw.kind !== "string") return null;
  const id = String(raw.messageId || messageId || "");
  return id ? { kind: raw.kind, messageId: id, requestId: raw.requestId || undefined } : null;
};
