import type { ChatMessage } from "./chatMessage";
import { isDocumentDraft } from "./types";

/**
 * 「문서」로 고칠 글(#2551). 대화의 마지막 결과가 아직 넣지 않은 문서 초안이면 그 초안을 고친다.
 * 예전에는 늘 편집기의 글을 보내, 초안을 받고 「둘째 문단만 바꿔 줘」라고 하면 편집기 글을 고쳤다.
 * 넣었거나(편집기에 이미 있음) 그 뒤에 다른 결과가 왔으면 편집기의 글을 쓴다.
 */
export const documentDraftBase = (
  messages: ChatMessage[],
  appliedIds: Set<string>
): { id: string; title: string; content: string } | null => {
  const last = [...messages].reverse().find((m) => m.role === "assistant" && m.draft);
  if (!last || appliedIds.has(last.id) || !isDocumentDraft(last.draft)) return null;
  const content = last.draft.content || "";
  if (!content.trim()) return null;
  return { id: last.id, title: last.draft.title || "", content };
};
