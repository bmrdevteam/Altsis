import { useEffect, useRef } from "react";
import type { TAlterPageContext } from "contexts/alterContext";
import type { ChatMessage } from "./chatMessage";
import { isDeckDraft, TAlterDraftResult } from "./types";

type TPut = NonNullable<TAlterPageContext["applyDeckDraft"]>;

/**
 * 발표 초안이 오면 바로 발표에 넣는다. 저장 전이고 되돌리기 한 번이면 없던 일이 되므로 카드를 한 번 더 누르게 하지 않는다.
 * 보낸 뒤에 다른 발표로 옮겼으면 넣지 않는다(카드의 넣기 단추로 넣는다).
 * @returns 발표 초안을 보낼 때 부른다
 */
const useDeckAutoPut = (messages: ChatMessage[], page: TAlterPageContext | null, put: (id: string, draft: TAlterDraftResult) => unknown) => {
  const waiting = useRef<{ target: TPut; since: number } | null>(null);
  const latest = useRef({ page, put });
  latest.current = { page, put };
  useEffect(() => {
    const wait = waiting.current;
    const last = messages[messages.length - 1];
    // 보낸 뒤에 온 답만 본다. 그사이 연 다른 대화의 옛 초안은 넣지 않는다.
    if (!wait || !isDeckDraft(last?.draft) || !(Date.parse(last.createdAt || "") >= wait.since)) return;
    waiting.current = null;
    if (latest.current.page?.applyDeckDraft === wait.target) latest.current.put(last.id, last.draft);
  }, [messages]);
  return () => {
    const target = latest.current.page?.applyDeckDraft;
    waiting.current = target ? { target, since: Date.now() } : null;
  };
};

export default useDeckAutoPut;
