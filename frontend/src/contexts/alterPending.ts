import { useCallback, useMemo, useState } from "react";

/** 누른 알림이 가리키는 것. 서버가 이 글·일정을 미리 읽어 Alter에 넘긴다(backend alter/tools/lib/noticeFacts.js). */
export type TAlterNotice = { type: "post" | "calendarEvent"; id: string };
/** 패널을 열며 바로 보낼 부탁 */
export type TAlterAsk = { text: string; notice?: TAlterNotice };

/** 패널 밖(알림 등)에서 Alter를 열 때 넘기는 것: 열 대화의 id나, 새 대화로 보낼 부탁. 패널이 받아 가면 비운다. */
const usePendingOpen = (openPanel: () => void) => {
  const [pendingConversationId, setPendingConversationId] = useState<string | null>(null);
  const [pendingAsk, setPendingAsk] = useState<TAlterAsk | null>(null);
  const openAlterConversation = useCallback(
    (conversationId: string) => {
      const id = String(conversationId || "").trim();
      if (!id) return;
      setPendingConversationId(id);
      openPanel();
    },
    [openPanel]
  );
  const askAlter = useCallback(
    (ask: TAlterAsk) => {
      if (!ask.text.trim()) return;
      setPendingAsk(ask);
      openPanel();
    },
    [openPanel]
  );
  const clearPendingConversation = useCallback(() => setPendingConversationId(null), []);
  const clearPendingAsk = useCallback(() => setPendingAsk(null), []);
  return useMemo(
    () => ({ pendingConversationId, openAlterConversation, clearPendingConversation, pendingAsk, askAlter, clearPendingAsk }),
    [pendingConversationId, openAlterConversation, clearPendingConversation, pendingAsk, askAlter, clearPendingAsk]
  );
};

export default usePendingOpen;
