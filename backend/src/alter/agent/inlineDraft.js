/**
 * 짧은 글은 문서 카드가 아니라 답 자체다. "송년 인사 문자 한 줄만"에 문서 카드(미리보기·PDF)가 생기면
 * 사용자는 카드를 열어 복사해야 한다(2026-12-11 실측). 모델이 문서 도구를 불렀더라도, 요청이 짧은 꼴을 정했고
 * 문서 종류를 말하지 않았으며 본문이 짧으면 코드가 답으로 옮긴다.
 */

import { isBriefRequest } from "../core/docContracts.js";
import { namesDocumentKind } from "../routing/rules/intent.js";

export const INLINE_DRAFT_MAX = 300;

/** 답으로 옮길 본문. 옮기지 않으면 null. */
export const inlineShortDraft = (draft, message) => {
  if (!draft || draft.kind !== "document") return null;
  const content = String(draft.content || "").trim();
  if (!content || content.length > INLINE_DRAFT_MAX) return null;
  if (!isBriefRequest(message) || namesDocumentKind(message)) return null;
  return content;
};

// 글 자체가 아니라 글에 대한 말: "이렇게 보내 보세요:", "원하시면 고쳐 드릴게요", 묻는 말.
const ABOUT_MESSAGE = /보내\s*보세요|써\s*보세요|어떠세요|어떨까요|예시|원하시면|드릴게요|드릴까요|고쳐|다듬|바꿔|아래|다음과\s*같|:\s*$|[?？]\s*$/m;

/**
 * 짧은 글 요청에 모델이 문서 도구 없이 글을 답으로 바로 준 경우, 그 답이 보낼 글 자체인가.
 * 같은 "문자 한 줄"이 어떤 때는 문서 도구를 거쳐 발신이 붙고, 어떤 때는 답으로 바로 와 발신이 빠졌다
 * (2026-12-11 6차 측정). 두 길이 같은 손질(withSender)을 받게 하려고 본다.
 * 글에 대한 말·목록·인용·질문이 섞였으면 글 자체가 아니다.
 */
export const isMessageBodyAnswer = (text, message) => {
  const body = String(text || "").trim();
  if (!body || body.length > INLINE_DRAFT_MAX) return false;
  if (!isBriefRequest(message) || namesDocumentKind(message)) return false;
  if (/^\s*(?:[-*>#|]|\d+\.)/m.test(body) || /["“”「」]/.test(body)) return false;
  return !ABOUT_MESSAGE.test(body);
};
