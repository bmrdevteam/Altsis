/** 스타일 입힌 문서 초안. Alter는 내용과 스타일 이름만 보내고 여기서 그린다. */
import { LOOKS } from "components/samples/looks";
import { drawDoc } from "components/samples/render/doc";
import type { ChatMessage } from "./chatMessage";
import { isDocumentDraft, TAlterDocumentDraftResult } from "./types";

type TDocument = { title: string; content: string };

/** 편집기에 넣고 카드에 보일 글 */
export const documentMarkdown = ({ content, doc, look, dressed }: TAlterDocumentDraftResult): string =>
  dressed ? dressed : doc && look && Object.hasOwn(LOOKS, look) ? drawDoc(doc, LOOKS[look]) : content;

/** 글자와 수만. 편집기를 거치면 색과 빈칸의 적는 법이 달라지므로 글이 같은지만 본다. */
const letters = (text: string) => text.replace(/<[^>]*>|&\w+;/g, "").replace(/[^\p{L}\p{N}]/gu, "");

/**
 * 다듬을 글이 Alter가 스타일을 입혀 준 것 그대로면 그 내용을 함께 보낸다. 색과 표를 글로 읽고 다시 쓰면 스타일이 흐트러진다.
 * 선생님이 글을 고쳤으면 고친 글을 그대로 보낸다.
 */
export const styledBase = (messages: ChatMessage[], current: TDocument) => {
  const now = letters(current.content);
  for (const { draft } of [...messages].reverse()) {
    if (!isDocumentDraft(draft) || !draft.doc || !now) continue;
    if (now !== letters(draft.content) && now !== letters(documentMarkdown(draft))) continue;
    return { docBase: { look: draft.look, doc: draft.doc }, currentContent: draft.content };
  }
  return null;
};
