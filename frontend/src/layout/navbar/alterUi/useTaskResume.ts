/**
 * 진행 중 작업 이어 하기(#877 Q3 B). 작업을 만든 대화가 지금 대화가 아니면 그 대화를 먼저 열고,
 * 열린 뒤 작업 카드 id로 다음 단계를 보낸다(본문 resume). 단계 내용은 서버가 카드에 저장해 둔 값으로 만든다.
 */
import { useCallback, useEffect, useRef } from "react";
import type { TAlterTask } from "./taskApi";
import { taskProgress } from "./taskApi";
import { resumeLabel, type TResumeRun } from "./useConfirmationResume";

type Options = {
  conversationId: string | null;
  isWorking: boolean;
  openConversation: (id: string) => Promise<unknown>;
  run: TResumeRun;
};

export const useTaskResume = ({ conversationId, isWorking, openConversation, run }: Options) => {
  const pending = useRef<{ conversationId: string; label: string; cardId: string } | null>(null);
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);

  // 작업의 대화가 열리면 그때 보낸다.
  useEffect(() => {
    const wait = pending.current;
    if (!wait || isWorking || conversationId !== wait.conversationId) return;
    pending.current = null;
    runRef.current(wait.label, wait.cardId);
  }, [conversationId, isWorking]);

  return useCallback(
    (task: TAlterTask) => {
      const { next, total, awaiting } = taskProgress(task);
      if (isWorking) return;
      // 확인 카드를 기다리는 작업은 그 카드가 있는 대화만 연다. 카드를 누르면 다음 단계로 이어진다(#877).
      if (!next) {
        if (awaiting && task.conversationId && task.conversationId !== conversationId) void openConversation(task.conversationId);
        return;
      }
      const label = resumeLabel(next.purpose, next.n, total);
      if (!task.conversationId || task.conversationId === conversationId) {
        runRef.current(label, task.cardId);
        return;
      }
      pending.current = { conversationId: task.conversationId, label, cardId: task.cardId };
      void openConversation(task.conversationId).then((result) => {
        if (result !== "opened") pending.current = null;
      });
    },
    [conversationId, isWorking, openConversation]
  );
};
