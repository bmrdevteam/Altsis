import { useEffect, useRef } from "react";
import type { TAlterPageContext } from "contexts/alterContext";
import type { ChatMessage } from "./chatMessage";
import { draftParts } from "./draftParts";
import { isSourceDraft, skillOfPage, skillOfSource, sourcePut } from "./sourceDraft";
import type { TAlterDraftResult } from "./types";

/**
 * 발표·시트·홈페이지 초안이 오면 열린 것에 바로 넣는다. 저장 전이고 되돌리기 한 번이면 없던 일이 되므로 카드를 한 번 더 누르게 하지 않는다.
 * 보낸 뒤에 다른 것을 열었으면 넣지 않는다(카드의 넣기 단추로 넣는다).
 * @returns 초안을 보낼 때 부른다
 */
const useSourceAutoPut = (messages: ChatMessage[], page: TAlterPageContext | null, put: (id: string, draft: TAlterDraftResult) => unknown) => {
  const waiting = useRef<{ target: unknown; since: number } | null>(null);
  const latest = useRef({ page, put });
  latest.current = { page, put };
  useEffect(() => {
    const wait = waiting.current;
    const last = messages[messages.length - 1];
    // 보낸 뒤에 온 답만 본다. 그사이 연 다른 대화의 옛 초안은 넣지 않는다.
    if (!wait || !last?.draft || !(Date.parse(last.createdAt || "") >= wait.since)) return;
    // 한 답에 초안이 여럿이면 열린 것에 맞는 하나만 넣는다. 나머지는 카드에서 보드를 고른다.
    const parts = draftParts(last).filter(({ draft }) => isSourceDraft(draft));
    if (!parts.length) return;
    waiting.current = null;
    for (const { id, draft } of parts) {
      if (isSourceDraft(draft) && sourcePut(latest.current.page, skillOfSource(draft)) === wait.target) return void latest.current.put(id, draft);
    }
  }, [messages]);
  return () => {
    const { page: open } = latest.current;
    const skill = skillOfPage(open);
    const target = skill && sourcePut(open, skill);
    waiting.current = target ? { target, since: Date.now() } : null;
  };
};

export default useSourceAutoPut;
