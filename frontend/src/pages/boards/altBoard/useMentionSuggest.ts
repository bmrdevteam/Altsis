import { KeyboardEvent, useEffect, useState } from "react";
import { isComposingKey } from "utils/imeEnter";
import { activeMentionQuery, insertMention } from "./boardChatWorkspace";

export type TMentionCandidate = {
  user: string;
  userId: string;
  userName: string;
  profile?: string;
};

type KeyHandler = (e: KeyboardEvent<HTMLTextAreaElement>) => void;

type Options = {
  /** 지금 입력칸 글 */
  text: string;
  setText: (value: string) => void;
  candidates: TMentionCandidate[];
  /** 고른 뒤 (입력칸에 다시 커서를 둔다) */
  afterPick: () => void;
  onSend: () => void;
  /** 목록이 쓰지 않은 키를 넘겨받을 처리 (글을 고치는 중의 Esc·Enter) */
  baseKeyDown?: KeyHandler;
};

const MAX_ROWS = 6;

/** 검색어가 이름이나 아이디에 든 사람을 몇 명만 */
export const matchMentions = (candidates: TMentionCandidate[], query: string) => {
  const q = query.toLowerCase();
  return candidates
    .filter((c) => !q || c.userName.toLowerCase().includes(q) || c.userId.toLowerCase().includes(q))
    .slice(0, MAX_ROWS);
};

/**
 * 입력칸에서 "@"로 사람 고르기. 목록이 떠 있는 동안 위아래로 옮기고 Enter·Tab으로 넣고 Esc로 닫는다.
 * 목록이 없거나 이름을 끝까지 쳤으면 Enter는 평소처럼 보낸다.
 */
export function useMentionSuggest({ text, setText, candidates, afterPick, onSend, baseKeyDown }: Options) {
  const query = activeMentionQuery(text);
  const [index, setIndex] = useState(0);
  const [closed, setClosed] = useState(false);
  const typing = query !== null;

  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    if (!typing) setClosed(false);
  }, [typing]);

  const list = query === null || closed ? [] : matchMentions(candidates, query);
  const active = Math.min(index, Math.max(list.length - 1, 0));

  const pick = (candidate: TMentionCandidate) => {
    setText(insertMention(text, candidate.userName));
    afterPick();
  };

  /** @returns 목록이 쓴 키면 true */
  const takesKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return false;
    if (e.key === "ArrowDown") setIndex((active + 1) % list.length);
    else if (e.key === "ArrowUp") setIndex((active - 1 + list.length) % list.length);
    else if (e.key === "Escape") setClosed(true);
    else if (e.key === "Tab") pick(list[active]);
    else if (e.key === "Enter" && list[active].userName !== query) pick(list[active]);
    else return false;
    return true;
  };

  const keyDownInList: KeyHandler = (e) => {
    if (isComposingKey(e.nativeEvent)) return; // 한글을 짓는 중의 키는 글자를 맺는 것이다
    if (takesKey(e)) {
      e.preventDefault();
      return;
    }
    if (baseKeyDown) {
      baseKeyDown(e);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return { list, active, pick, onKeyDown: list.length > 0 ? keyDownInList : baseKeyDown };
}
