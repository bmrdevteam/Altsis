/**
 * 짧은 글은 문서 카드가 아니라 답 자체다. "송년 인사 문자 한 줄만"에 문서 카드(미리보기·PDF)가 생기면
 * 사용자는 카드를 열어 복사해야 한다(2026-12-11 실측). 모델이 문서 도구를 불렀더라도, 요청이 짧은 꼴을 정했고
 * 문서 종류를 말하지 않았으며 본문이 짧으면 코드가 답으로 옮긴다.
 */

import { isBriefRequest } from "../core/docContracts.js";
import { namesDocumentKind } from "../skills/intent.js";

export const INLINE_DRAFT_MAX = 300;

/** 답으로 옮길 본문. 옮기지 않으면 null. */
export const inlineShortDraft = (draft, message) => {
  if (!draft || draft.kind !== "document") return null;
  const content = String(draft.content || "").trim();
  if (!content || content.length > INLINE_DRAFT_MAX) return null;
  if (!isBriefRequest(message) || namesDocumentKind(message)) return null;
  return content;
};
