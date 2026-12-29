/**
 * 확인 카드를 누른 뒤 남은 단계를 잇는다(#866 3차). 서버가 돌려준 plan에 기다리는 단계가 있으면
 * 카드 id만 실어 다음 턴을 보낸다(본문 resume). 단계 내용은 서버가 카드에 저장해 둔 값으로 만든다.
 * 한 계획은 단계 수만큼만 잇고, 같은 단계를 두 번 보내지 않는다.
 */
import { useCallback, useEffect, useRef } from "react";
import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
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
const RESUME_HEAD = "남은 단계 이어 하기 ";
export const resumeLabel = (purpose: string, n: number, total: number) => `${RESUME_HEAD}${n}/${total}: ${purpose}`;

/**
 * 이어 하기 말풍선을 그릴 때의 글. 대화 기록(서버 core/stepResume.js resumeLabel과 같은 글자)은 그대로 두고, 다른 언어 화면에서
 * 머리말만 사전 글로 바꾼다. 뒤의 단계 글은 Alter가 지은 글이라 그대로다. 이 꼴이 아닌 글은 그대로 돌려준다.
 */
export const resumeLabelShown = (content: string): string => {
  if (i18n.language === DEFAULT_LOCALE || !content.startsWith(RESUME_HEAD)) return content;
  const rest = content.slice(RESUME_HEAD.length);
  const at = rest.indexOf(": ");
  const [n, total] = (at > 0 ? rest.slice(0, at) : "").split("/").map(Number);
  if (!Number.isInteger(n) || !Number.isInteger(total) || n < 1 || total < n) return content;
  return i18n.t("alter:resume.label", { n, total, purpose: rest.slice(at + 2) });
};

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
