import { useRef } from "react";
import useLeaveGuard, { LEAVE_MESSAGE } from "hooks/useLeaveGuard";

/**
 * 라이브러리 새 항목·수정 창 지키기(#2570).
 * - 쓴 것이 있는지(열 때 값과 다른지) 본다: 뒤로·다른 화면·파일로 추가가 묻지 않고 쓴 글을 버렸다.
 * - 학습정보(편집기 HTML)를 지침(글 칸)으로 바꾸면 태그를 글자로 남기지 않고 글만 남긴다.
 */
export type ComposeSnapshot = { kind: string; visibility: string; title: string; content: string; skillTags: string[] };

export const composeChanged = (a: ComposeSnapshot | null, b: ComposeSnapshot) =>
  !!a && JSON.stringify(a) !== JSON.stringify(b);

export const composeIsEmpty = (title: string, content: string) => !title.trim() && !plainText(content).trim();

/** 편집기 HTML을 글로: 문단·줄바꿈은 줄로, 나머지 태그는 뺀다. 태그가 없으면 그대로. */
export const plainText = (html: string) => {
  if (!/<[a-z][^>]*>/i.test(html)) return html;
  const withBreaks = html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6])>/gi, "\n");
  const doc = new DOMParser().parseFromString(withBreaks, "text/html");
  return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
};

/** 창을 열 때 값을 기억해 두고, 쓴 것이 있으면 떠나기 전에 묻는다. */
export const useComposeGuard = (active: boolean, current: ComposeSnapshot) => {
  const openedRef = useRef<ComposeSnapshot | null>(null);
  const dirty = () => active && composeChanged(openedRef.current, current);
  useLeaveGuard(dirty);
  return {
    open: (snap: ComposeSnapshot | null) => (openedRef.current = snap),
    confirmLeave: () => !dirty() || window.confirm(LEAVE_MESSAGE),
  };
};
