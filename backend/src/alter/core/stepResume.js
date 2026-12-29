/**
 * 남은 단계 이어 하기(#866 2차). 계획(core/stepPlan.js)은 처음 카드 한 곳에만 있고, 이어 하는 턴이 낸 새 카드는
 * 그 계획을 가리키는 표시(planRef: { cardId, n })만 가진다. 상태가 한 곳에만 있어 두 카드가 엇갈려 고치지 않는다.
 *
 * 이어 하는 턴의 메시지는 사용자가 보낸 글이 아니라 서버가 아는 값으로만 만든다:
 * 카드의 원래 요청, 사용자 말에서 확인한 단계의 quote, 앞 단계가 저장한 대상 id.
 * 쓰기 단계는 이어 가도 새 확인 카드를 받는다(자동 승인 없음). 도메인을 import하지 않는다.
 */

import { awaitStep, markStep, nextStep, showSteps } from "./stepPlan.js";

/** 이어 하는 턴이 끝나지 않고 멈췄을 때, 이 시간이 지나면 같은 단계를 다시 이어 할 수 있다. */
export const CLAIM_STALE_MS = 10 * 60 * 1000;

const oneLine = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** 저장 결과에서 다음 단계가 대상으로 쓸 값. 종류와 id만 받는다. */
export const savedTarget = (saved) => {
  const kind = oneLine(saved?.kind, 20);
  const id = oneLine(saved?.id, 40);
  return /^[a-z_]{2,20}$/.test(kind) && /^[A-Za-z0-9_-]{1,40}$/.test(id) ? { kind, id } : null;
};

/** 다른 턴이 이 계획의 단계를 하고 있는가(맡은 지 CLAIM_STALE_MS가 지나지 않음). */
export const inProgress = (plan, now = Date.now()) => {
  if (!Number.isInteger(plan?.current)) return false;
  const at = new Date(plan.currentAt || 0).getTime();
  return !!at && now - at < CLAIM_STALE_MS;
};

/**
 * 다음 단계를 맡는다. 맡을 수 없으면 null.
 * expected는 저장소가 "읽은 뒤 바뀌지 않았을 때만" 바꾸는 데 쓴다(겹친 이어하기 요청 가운데 하나만 통과).
 */
export const claimNext = (plan, now = Date.now()) => {
  if (inProgress(plan, now)) return null;
  const step = nextStep(plan, now);
  if (!step) return null;
  const resumes = Number(plan.resumes) || 0;
  return {
    step,
    expected: { planId: plan.id, resumes },
    plan: { ...plan, resumes: resumes + 1, current: step.n, currentAt: new Date(now).toISOString() },
  };
};

const withoutCurrent = ({ current, currentAt, ...rest }) => rest;

/**
 * 카드 하나를 누른 결과를 계획에 적는다. 이어 하는 턴이 낸 카드면 n이 그 단계다.
 * 처음 카드(n 없음)가 저장에 성공하면 저장한 대상만 남긴다. 실패·취소는 settlePlan이 닫는다.
 */
export const recordCard = (plan, { n = null, ok, saved = null, note = "", shown = [] } = {}) => {
  const target = savedTarget(saved);
  const next = Number.isInteger(n) ? withoutCurrent(markStep(plan, n, { ok, saved: target, note })) : ok && target ? { ...plan, saved: target } : plan;
  // 카드 결과에 다시 읽은 값을 실었으면(shown: 그 값을 실은 도구) 바로 뒤 보여 주기 단계는 끝났다(#1176 #1177).
  return ok && Array.isArray(shown) && shown.length ? showSteps(next, shown) : next;
};

/**
 * 이어 한 턴이 끝난 뒤. 카드를 냈으면 그 단계는 승인 필요가 되고, 카드를 누를 때 완료·실패를 적는다(#877).
 * 카드 없이 끝난 읽기 단계는 완료, 카드를 내지 못한 쓰기 단계는 실패로 적고 뒤 단계는 하지 않는다.
 * same은 이 단계의 쓰기가 이미 되어 있었다는 표시다(앞 카드가 같은 저장을 했거나 대상이 벌써 그 상태, #1176). 완료로 적는다.
 */
export const finishTurn = (plan, n, { issued, ok, card = null, same = false }) => {
  const step = (plan?.steps || []).find((one) => one.n === n);
  if (issued) {
    if (!card?.id || !step || (step.status !== "pending" && step.status !== "awaiting")) return plan;
    return withoutCurrent(awaitStep(plan, n, { cardId: card.id, expiresAt: card.expiresAt }));
  }
  if (!step || (step.status !== "pending" && step.status !== "awaiting")) return withoutCurrent(plan);
  if (ok && same) return withoutCurrent(markStep(plan, n, { ok: true, note: "이미 되어 있어 다시 저장하지 않음" }));
  const done = ok && step.kind === "read";
  return withoutCurrent(markStep(plan, n, { ok: done, note: done ? "" : "확인 카드를 만들지 못함" }));
};

/**
 * 이어 하는 턴을 대화에 남길 사용자 쪽 글(#1237). 모델이 받는 메시지(아래 resumeMessage)는 도구 이름·대상 id·지시가 섞여
 * 사용자가 한 말처럼 대화와 목록 미리보기에 보였다. 저장·목록에는 화면 말풍선(useConfirmationResume.ts resumeLabel)과 같은 이 글을 쓴다.
 */
export const resumeLabel = ({ plan, step }) => `남은 단계 이어 하기 ${step.n}/${(plan?.steps || []).length}: ${oneLine(step.purpose || step.quote, 80)}`;

/**
 * 이어 하는 턴에 모델이 받을 메시지. 모두 서버가 저장해 둔 값이다.
 * quote는 계획을 만들 때 사용자 자신의 말에서 찾은 구절이라 사용자가 시킨 일이다.
 */
export const resumeMessage = ({ request, plan, step }) => {
  const total = (plan?.steps || []).length;
  // 따로 승인해 달라고 해 뒤로 미룬 새 쓰기(fresh, #1364)는 앞 카드가 저장한 대상과 상관없다. 첫 턴에 도구가 검증한 입력을 준다.
  const prepared = step.fresh && step.input ? JSON.stringify(step.input) : "";
  const target = step.fresh
    ? `이 단계는 앞 카드와 따로 하는 새 쓰기입니다. 앞 단계에서 저장한 대상을 고치지 마세요.${prepared.length <= 1500 ? ` 첫 턴에 준비한 입력: ${prepared}` : ""}`
    : plan?.saved ? `앞 단계에서 저장한 대상: ${plan.saved.kind} id ${plan.saved.id}. 대상은 이 id로 정하고 제목으로 다시 찾지 마세요.` : "";
  return [
    `[남은 단계 이어 하기 ${step.n}/${total}] 사용자가 앞 확인 카드를 눌렀습니다. 이번에는 이 단계 하나만 하세요: "${oneLine(step.quote, 80)}"(${step.tool}).${step.purpose && step.purpose !== step.quote ? ` 이 말 가운데 이번에 할 일: 「${oneLine(step.purpose, 80)}」.` : ""}`,
    target,
    // 한 단계 말에 일이 여럿이면(「댓글 A와 B를 순서대로 달고 공개로」, quote 80자 안) 댓글 하나만 하고 끝내 나머지가 빠졌다(#1494). 모두 한 카드에 담게 한다.
    step.kind === "write"
      ? "저장은 새 확인 카드로만 합니다. 앞 확인 카드가 이미 한 저장은 다시 하지 마세요. 이 단계 말에 일이 여럿(댓글 둘, 그 뒤 공개 등)이면 하나만 하고 끝내지 말고, 일마다 그 도구를 불러 말한 순서대로 이번 한 카드에 모두 담으세요."
      : "",
    step.show ? "이 단계는 보여 주기입니다. 앞 단계가 저장한 대상을 읽는 도구로 읽어 보여 주고, 저장 도구는 부르지 마세요." : "",
    `원래 요청: ${oneLine(String(request || "").split("\n")[0], 200)}`,
  ]
    .filter(Boolean)
    .join("\n");
};

// 이어 하는 턴의 쓰기 상태는 서버가 만든 객체만 쓴다. 화면이 보낸 JSON은 여기 들어오지 않아 흉내 낼 수 없다.
const serverTurns = new WeakSet();

/**
 * 이어 하는 턴의 쓰기 상태(runAlterAgent writeTurn). 새 카드는 planRef로 계획을 가리킨다.
 * resume: 이 단계가 읽기인지(stepKind), 계획을 건 카드가 저장한 것(homeItems), 앞 단계가 저장한 대상(planSaved).
 * 쓰기 도구는 이 값으로 같은 저장을 두 번 하지 않는다(tools/lib/resumeGuard.js, #1176 #1177).
 */
export const serverWriteTurn = (planRef, { stepKind = "", homeItems = [], planSaved = null } = {}) => {
  const turn = { issued: false, planRef: { cardId: String(planRef.cardId), n: planRef.n }, stepKind, homeItems, planSaved };
  serverTurns.add(turn);
  return turn;
};

export const isServerWriteTurn = (turn) => !!turn && typeof turn === "object" && serverTurns.has(turn);
