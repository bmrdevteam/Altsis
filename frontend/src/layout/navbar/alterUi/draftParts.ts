import type { ChatMessage } from "./chatMessage";
import { isDocumentDraft, TAlterDraftResult } from "./types";

/**
 * 한 답에 담긴 초안들(서버 core/draftBundle.js)을 초안마다 한 줄로 나눈다. 카드·넣을 곳·되돌리기가 저마다 따로 움직인다.
 * 글 문서끼리 묶인 것은 문서 카드가 함께 그린다(DocumentDraftCard.tsx). 확인 카드는 마지막 초안의 것이다.
 */
export const draftParts = (msg: ChatMessage): ChatMessage[] => {
  const earlier = (msg.draft as { earlier?: TAlterDraftResult[] } | null | undefined)?.earlier;
  if (!msg.draft || !Array.isArray(earlier)) return [msg];
  const together = (one: TAlterDraftResult) => isDocumentDraft(msg.draft) && isDocumentDraft(one);
  const apart = earlier.filter((one) => !together(one));
  if (!apart.length) return [msg];
  return [
    ...apart.map((draft, at) => ({ ...msg, id: `${msg.id}#${at}`, draft, review: null, confirmation: null })),
    { ...msg, draft: { ...msg.draft, earlier: earlier.filter(together) } as TAlterDraftResult },
  ];
};
