/**
 * 확인 카드를 누른 뒤 남은 단계를 잇는다(#866 3차). 서버가 돌려준 plan에 기다리는 단계가 있으면
 * 카드 id만 실어 다음 턴을 보낸다(본문 resume). 단계 내용은 서버가 카드에 저장해 둔 값으로 만든다.
 * 한 계획은 단계 수만큼만 잇고, 같은 단계를 두 번 보내지 않는다.
 */
import { useCallback, useEffect, useRef } from "react";
import { stepHead, type TAlterPlanStatus } from "./confirmationApi";

export type TResumeRun = (label: string, cardId: string) => void;

/**
 * 이어 할 다음 단계. 계획이 닫혔거나 기다리는 단계가 없으면 null.
 * 단계는 차례대로 한다. 앞 단계가 확인 카드를 기다리면(awaiting) 뒤 단계를 보내지 않는다(#1494). 규칙은 stepHead 한 곳에 있다.
 */
export const nextResumeStep = (plan?: TAlterPlanStatus | null) => {
  if (!plan || plan.state !== "open" || !plan.cardId) return null;
  return stepHead(plan.steps).next;
};

/** 말풍선에 보일 글. 서버는 이 글을 쓰지 않고 카드에 저장된 단계로 턴을 만든다. */
export const resumeLabel = (purpose: string, n: number, total: number) => `남은 단계 이어 하기 ${n}/${total}: ${purpose}`;

export const useConfirmationResume = (run: TResumeRun) => {
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);
  // 계획 id와 단계 번호. 같은 단계를 두 번 보내지 않는다.
  const sent = useRef(new Set<string>());
  return useCallback((plan?: TAlterPlanStatus | null) => {
    const step = nextResumeStep(plan);
    if (!plan || !step) return;
    const key = `${plan.id}:${step.n}`;
    if (sent.current.has(key)) return;
    sent.current.add(key);
    // 카드 결과가 말풍선에 그려지고 작업 중 표시가 풀린 뒤에 보낸다.
    window.setTimeout(() => runRef.current(resumeLabel(step.purpose, step.n, plan.steps.length), plan.cardId), 0);
  }, []);
};
