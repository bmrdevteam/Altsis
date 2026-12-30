/**
 * 대화를 다시 열었는데 누른 카드의 일을 서버가 아직 하는 중이면(그림·초안), 끝날 때까지 기다렸다 결과를 보인다.
 * 이 창에서 방금 누른 카드는 누른 자리(answerConfirmation)가 기다리므로 busyIds로 뺀다.
 */
import { useEffect, useRef } from "react";
import type { AlterConfirmationCard } from "./confirmationCard";
import { waitForConfirmationResult } from "./confirmationApi";

type TRow = { confirmation?: AlterConfirmationCard | null };

/** 서버가 아직 하는 중인 카드의 id. 없으면 "". */
export const runningCardId = (messages: TRow[], busyIds: Set<string>): string =>
  messages.find(({ confirmation: card }) => card?.unfinished === "running" && !busyIds.has(card.id))?.confirmation?.id || "";

const useRunningCard = (args: { on: boolean; conversationId: string | null; messages: TRow[]; busyIds: Set<string>; onDone: (card: AlterConfirmationCard) => void }) => {
  const { on, conversationId, messages, busyIds, onDone } = args;
  const cardId = on && conversationId ? runningCardId(messages, busyIds) : "";
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    if (!cardId || !conversationId) return undefined;
    let stopped = false;
    void waitForConfirmationResult(conversationId, cardId, 24, 5000, () => stopped).then((card) => {
      if (card && !stopped) doneRef.current(card);
    });
    return () => {
      stopped = true;
    };
  }, [cardId, conversationId]);
};

export default useRunningCard;
