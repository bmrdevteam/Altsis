import type { ChatMessage } from "./chatMessage";
import { isDocumentDraft, isSyllabusDraft } from "./types";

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
  const content = last.draft.dressed || last.draft.content || "";
  if (!content.trim()) return null;
  return { id: last.id, title: last.draft.title || "", content };
};

/** 이 대화에서 가장 최근에 만든 강의계획서 초안의 칸. 「7주차에 표 추가」가 앞 초안을 이어 고치게 한다(#2953). */
export const lastSyllabusItems = (messages: ChatMessage[]): Array<{ field: string; value: string }> => {
  const last = [...messages].reverse().find((m) => m.role === "assistant" && isSyllabusDraft(m.draft));
  return last && isSyllabusDraft(last.draft) ? last.draft.items : [];
};

const PASTED_LINES = 3;
const PASTED_CHARS = 80;
/** 점검할 글을 입력칸에 붙여 넣었는가. 그러면 화면에 열린 문서가 없어도 점검한다(서버의 givesInline과 같은 크기). */
export const pastesDocument = (text: string): boolean => {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  return lines.length > PASTED_LINES && lines.join("").length >= PASTED_CHARS;
};
