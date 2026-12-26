import { useRef } from "react";
import useLeaveGuard, { leaveMessage } from "hooks/useLeaveGuard";

/**
 * 라이브러리 새 항목·수정 창 지키기(#2570).
 * - 쓴 것이 있는지(열 때 값과 다른지) 본다: 뒤로·다른 화면·파일로 추가가 묻지 않고 쓴 글을 버렸다.
 * - 학습정보(편집기 HTML)를 지침(글 칸)으로 바꾸면 태그를 글자로 남기지 않고 글만 남긴다.
 *   원래 글은 기억해 두어, 지침 칸에서 고치지 않고 학습정보로 돌아오면 표·정렬이 그대로 돌아온다(#2607).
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

export type KindSwitchMemo = { rich: string; plain: string } | null;

/** 지침으로: 글만 남기고, 서식이 있던 원래 글을 기억한다. */
export const contentForInstruction = (content: string) => {
  const plain = plainText(content);
  return { content: plain, memo: plain === content ? null : { rich: content, plain } };
};

/** 학습정보로: 지침 칸에서 고치지 않았으면 원래 글을 돌려준다. */
export const contentForLearning = (content: string, memo: KindSwitchMemo) =>
  memo && memo.plain === content ? memo.rich : content;

/** 창을 열 때 값을 기억해 두고, 쓴 것이 있으면 떠나기 전에 묻는다. */
export const useComposeGuard = (opened: ComposeSnapshot, current: ComposeSnapshot) => {
  const openedRef = useRef<ComposeSnapshot | null>(opened);
  const kindMemoRef = useRef<KindSwitchMemo>(null);
  const dirty = () => composeChanged(openedRef.current, current);
  useLeaveGuard(dirty);
  return {
    /** 저장했거나 버리기로 했다. 더 묻지 않는다. */
    release: () => { openedRef.current = null; },
    /** 서버에서 바뀐 칸(파일 바꾸기로 새로 읽은 글)은 쓴 것으로 보지 않는다. */
    rebase: (patch: Partial<ComposeSnapshot>) => { if (openedRef.current) openedRef.current = { ...openedRef.current, ...patch }; },
    toInstruction: (content: string) => {
      const next = contentForInstruction(content);
      if (next.memo) kindMemoRef.current = next.memo;
      return next.content;
    },
    toLearning: (content: string) => contentForLearning(content, kindMemoRef.current),
    confirmLeave: () => !dirty() || window.confirm(leaveMessage()),
  };
};
