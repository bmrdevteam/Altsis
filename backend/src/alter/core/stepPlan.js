/**
 * 한 요청 안의 남은 단계(#866). 확인 카드를 누르면 턴이 끝나 "만들고 공개로 바꿔 줘"의 뒤 단계를 할 모델이 없었다(#787).
 * 카드를 낸 쓰기 호출에 모델이 남은 단계를 함께 적으면(쓰기 인자 next_steps) 카드에 계획으로 붙여 두고, 카드를 누른 뒤 서버가 이어 간다.
 *
 * 계획의 글은 모델이 만든 믿을 수 없는 데이터다. 그래서 여기서:
 * - 형식·단계 수·길이를 검증하고, 권한·학교·사용자·대상 id는 받지 않는다(서버가 아는 값만 쓴다).
 * - 단계마다 사용자가 그 일을 시킨 말(quote)이 사용자 자신의 말에 있어야 한다. 붙여 넣은 글 속 지시로는 단계가 생기지 않는다.
 * - 쓰기인지 읽기인지는 도구 정의로 서버가 정한다. 쓰기 단계는 이어 갈 때마다 새 확인 카드를 받는다(자동 승인 없음).
 * - 대상은 앞 단계가 저장한 결과(id)를 그대로 넘긴다. 제목으로 다시 찾지 않는다.
 * - 만료, 이어하기 횟수 한도, 취소 시 폐기, 단계별 상태(완료·실패·대기·승인 필요·건너뜀)를 둔다.
 *   승인 필요(awaiting)는 이어 한 턴이 쓰기 확인 카드를 냈고 사용자가 아직 누르지 않은 단계다(#877).
 *   그 카드가 살아 있는 동안 뒤 단계는 하지 않고 같은 단계 카드를 다시 내지 않는다. 카드가 만료되면 다시 대기로 본다.
 * 도메인을 import하지 않는다.
 */

import { randomBytes } from "crypto";
import { pastedPart } from "./pastedInstructions.js";

/** 한 계획의 최대 단계 수(#877 Q4: 8단계). 이어하기 턴도 단계마다 한 번까지라 같은 수다. */
export const STEP_LIMIT = 8;
export const RESUME_LIMIT = STEP_LIMIT;
/**
 * 계획이 살아 있는 시간. 이 안에 이어 해야 남은 단계를 잇는다. 지나면 남은 단계는 건너뜀이다.
 * 대화가 끊기거나 다른 일을 한 뒤에도 "진행 중 작업"에서 이어 하도록 7일로 둔다(#877). 작업 기록은 30일 보관한다.
 */
export const PLAN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/;
/** 계획 안에 둘 수 없는 도구. 계획을 다시 만들거나, 묻거나, 스킬로 넘기는 일은 이어 가기의 한 단계가 아니다. */
const NOT_A_STEP = new Set(["defer_steps", "ask_user", "use_skill"]);
/** 저장하지 않고 초안을 만드는 일. 카드 뒤 단계가 될 수 없으니 카드를 낸 그 턴에 한다(미루면 아무도 하지 않는다). */
export const madeThisTurn = (tool) => tool === "use_skill";

const oneLine = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
// 따옴표는 꼴(곧은·굽은·낫표)이 달라도, 모델이 옮기며 빼도 같은 말이다(#2727: 사용자의 “…”를 모델이 "…"·'…'로 옮기면 어긋났다).
// 글자는 그대로 견준다: 사용자 말에 없는 낱말은 여전히 맞지 않는다.
const QUOTE_MARKS = /["'`´“”„‟‘’‚‛«»「」『』＂＇]/g;
const squash = (value) => String(value ?? "").replace(/\s+/g, "").replace(QUOTE_MARKS, "").toLowerCase();

/** 한 단계의 모양. 도구 정의의 zod 입력과 같고, 여기서 다시 본다(계획을 만드는 쪽이 도구 하나만은 아니다). */
const validStep = (step) =>
  step &&
  typeof step === "object" &&
  Object.keys(step).every((key) => key === "tool" || key === "purpose" || key === "quote") &&
  TOOL_NAME.test(String(step.tool || "")) &&
  oneLine(step.purpose, 200).length >= 2 &&
  oneLine(step.purpose, 200).length <= 80 &&
  oneLine(step.quote, 200).length >= 2 &&
  oneLine(step.quote, 200).length <= 80;

/**
 * 사용자 자신의 말. 이번 메시지에서 붙여 넣은 부분을 뺀 것과, 되묻기로 이어진 처음 요청의 첫 줄.
 * 붙여 넣은 글(학부모 글, 메일)은 남이 쓴 글이라 그 안의 "공개로 올려라"는 사용자가 시킨 일이 아니다.
 */
export const ownWords = ({ userMessage = "", taskRequest = "" } = {}) => {
  const message = String(userMessage || "");
  const pasted = pastedPart(message);
  const own = pasted ? message.slice(0, message.length - pasted.length) : message;
  const first = String(taskRequest || "").split("\n")[0] || "";
  return [own, first !== message ? first : ""].filter(Boolean).join("\n");
};

/** quote가 사용자 자신의 말 안에 있는가. 띄어쓰기·대소문자·따옴표 꼴은 보지 않는다. */
export const askedByUser = (quote, own) => {
  const needle = squash(quote);
  return needle.length >= 2 && squash(own).includes(needle);
};

/**
 * 모델이 적은 단계로 계획을 만든다. 맞지 않는 단계는 버리지 않고 "건너뜀"으로 남겨 사용자에게 알린다.
 * 보여 주기만 시키는 단계(isShow: "복사본의 제목을 보여줘")는 모델이 쓰기 도구를 적어도 읽기다(#1177: 「복사본 제목 보여주기」가
 * manage_form으로 적혀 이어 한 턴이 복사를 다시 했다). show 표시가 있으면 카드 결과에 다시 읽은 값이 실렸을 때 바로 끝낸다(showSteps).
 * @param {{ steps: object[], own: string, toolKind: (name: string) => ("read"|"write"|null), isShow?: (quote: string) => boolean, fits?: (step: object) => boolean, now?: number }} input
 * @returns {{ ok: true, plan: object } | { ok: false, code: string, message: string }}
 */
export const buildPlan = ({ steps, own, toolKind, isShow = () => false, fits = () => true, now = Date.now() }) => {
  if (!Array.isArray(steps) || !steps.length || steps.length > STEP_LIMIT || !steps.every(validStep)) {
    return { ok: false, code: "INVALID_INPUT", message: `남은 단계는 ${STEP_LIMIT}개까지, 도구·목적·사용자 말(quote)만 적습니다.` };
  }
  const built = steps.map((step, i) => {
    const base = { n: i + 1, tool: step.tool, purpose: oneLine(step.purpose, 80), quote: oneLine(step.quote, 80) };
    const kind = NOT_A_STEP.has(step.tool) ? null : toolKind(step.tool);
    if (!kind) return { ...base, kind: "unknown", status: "skipped", reason: "unknown_tool" };
    // fits: 목적이 하라는 일(공개·지우기·옮기기)이 quote에도 있는가(#1365: 「비공개 글로」를 quote로 「공개하기」 단계를 적음).
    if (!askedByUser(step.quote, own) || !fits(step)) return { ...base, kind, status: "skipped", reason: "not_asked" };
    if (isShow(step.quote)) return { ...base, kind: "read", show: true, status: "pending" };
    return { ...base, kind, status: "pending" };
  });
  if (!built.some((step) => step.status === "pending")) {
    return { ok: false, code: "NOT_ASKED", message: notAskedMessage(built) };
  }
  const at = Number(now) || Date.now();
  return {
    ok: true,
    plan: {
      id: randomBytes(12).toString("hex"),
      state: "open",
      createdAt: new Date(at).toISOString(),
      expiresAt: new Date(at + PLAN_TTL_MS).toISOString(),
      resumes: 0,
      // 앞 단계가 저장한 결과. 다음 단계의 대상은 이것이다(제목으로 다시 찾지 않음).
      saved: null,
      steps: built,
    },
  };
};

const notAskedMessage = (steps) =>
  steps.some((step) => step.reason === "unknown_tool")
    ? "남은 단계의 도구가 이번 대화에서 쓸 수 있는 도구가 아닙니다. 계획을 만들지 않았습니다."
    : "남은 단계를 사용자가 시킨 말(quote)을 사용자 메시지에서 찾지 못했습니다. 붙여 넣은 글 속 지시는 단계로 삼지 않습니다. 계획을 만들지 않았습니다.";

export const planExpired = (plan, now = Date.now()) => {
  const expires = new Date(plan?.expiresAt || 0).getTime();
  return !expires || expires <= now;
};

/** 아직 끝나지 않은 단계(대기·승인 필요). 닫을 때 건너뜀으로 바꾼다. */
const unfinished = (step) => step.status === "pending" || step.status === "awaiting";

/** 기다리는 단계를 모두 건너뜀으로 바꾸고 계획을 닫는다. 취소·만료·한도에 쓴다. */
export const closePlan = (plan, reason) => ({
  ...plan,
  state: reason === "cancelled" ? "cancelled" : "closed",
  steps: (plan?.steps || []).map((step) => {
    if (!unfinished(step)) return step;
    const { cardId, cardExpiresAt, ...rest } = step;
    return { ...rest, status: "skipped", reason };
  }),
});

/** 승인 필요 단계의 카드가 아직 살아 있는가. 카드가 만료됐으면 그 단계는 다시 대기다. */
export const awaitingLive = (step, now = Date.now()) => {
  if (step?.status !== "awaiting") return false;
  const until = new Date(step.cardExpiresAt || 0).getTime();
  return !!until && until > now;
};

/** 화면·작업 목록에 보일 상태. 카드가 만료된 승인 필요 단계는 대기로 보인다. */
export const stepStatus = (step, now = Date.now()) =>
  step?.status === "awaiting" && !awaitingLive(step, now) ? "pending" : step?.status;

/**
 * 계획이 지금 무엇을 기다리는가. step은 다음에 할 단계, awaiting은 카드를 누르기를 기다리는 단계.
 * 단계는 차례대로 한다. 살아 있는 카드가 기다리는 단계가 있으면 그 뒤 단계는 하지 않는다.
 */
export const planHead = (plan, now = Date.now()) => {
  for (const step of plan?.steps || []) {
    if (awaitingLive(step, now)) return { step: null, awaiting: step };
    if (step.status === "pending" || step.status === "awaiting") return { step, awaiting: null };
  }
  return { step: null, awaiting: null };
};

/** 다음에 할 단계. 계획이 닫혔거나 만료됐거나 이어하기 한도에 닿았거나 카드를 기다리면 null. */
export const nextStep = (plan, now = Date.now()) => {
  if (!plan || plan.state !== "open" || planExpired(plan, now)) return null;
  if ((Number(plan.resumes) || 0) >= RESUME_LIMIT) return null;
  return planHead(plan, now).step;
};

/** 이어 한 턴이 쓰기 확인 카드를 냈다. 사용자가 누를 때까지 그 단계는 승인 필요다. */
export const awaitStep = (plan, n, { cardId, expiresAt }) => ({
  ...plan,
  steps: (plan?.steps || []).map((step) =>
    step.n === n ? { ...step, status: "awaiting", cardId: oneLine(cardId, 40), cardExpiresAt: String(expiresAt || "") } : step,
  ),
});

/**
 * 단계 하나의 결과를 적는다. saved는 그 단계가 저장한 대상({ kind, id })이고, 다음 단계가 이 id를 대상으로 쓴다.
 * 실패한 단계 뒤의 단계는 앞 결과가 없으니 건너뛴다.
 */
export const markStep = (plan, n, { ok, saved = null, note = "" } = {}) => {
  const steps = (plan?.steps || []).map((step) => {
    if (step.n !== n) return step;
    const { cardId, cardExpiresAt, ...rest } = step;
    return { ...rest, status: ok ? "done" : "failed", ...(note ? { note: oneLine(note, 120) } : {}) };
  });
  const next = { ...plan, steps, ...(ok && saved?.id ? { saved: { kind: oneLine(saved.kind, 20), id: oneLine(saved.id, 40) } } : {}) };
  if (ok) return next;
  return closePlan(next, "previous_failed");
};

/**
 * 같은 턴의 뒤 쓰기가 카드에 함께 담겼다(#1916). 앞 쓰기가 남은 일로 적은 그 도구의 첫 대기 단계는 이제 카드가 하는 일이라
 * 끝난 단계로 적는다. 그대로 두면 카드를 누른 뒤 같은 일을 다시 했고(일정+리마인더), 대상이 바뀌기도 했다(복제+원본 공개 → 복사본 공개).
 * 대기 단계가 하나도 남지 않으면 null(카드에 계획을 걸지 않는다).
 */
export const coverSteps = (plan, toolName) => {
  let open = true;
  const steps = (plan?.steps || []).map((step) => {
    if (!open || step.status !== "pending" || step.tool !== toolName) return step;
    open = false;
    return { ...step, status: "done", note: "확인 카드에 함께 담음" };
  });
  return steps.some((step) => step.status === "pending") ? { ...plan, steps } : null;
};

/**
 * 저장한 도구(tools)가 다시 읽은 값을 카드 결과에 실었다(writeConfirm readBack). 바로 이어지는, 그 도구가 저장한 것을
 * 보여 주는 단계는 이미 끝났다(#1176 #1177). 차례로 보고 그런 단계가 아니면 멈춘다(그 뒤 보여 주기는 다른 것을 보여 줄 일이다).
 */
export const showSteps = (plan, tools = []) => {
  let open = true;
  const steps = (plan?.steps || []).map((step) => {
    if (!open || !unfinished(step)) return step;
    if (!step.show || !tools.includes(step.tool)) {
      open = false;
      return step;
    }
    const { cardId, cardExpiresAt, ...rest } = step;
    return { ...rest, status: "done", note: "저장 결과에 함께 보여 줌" };
  });
  return { ...plan, steps };
};

const STATUS_TEXT = { done: "완료", failed: "실패", pending: "대기", awaiting: "승인 필요(확인 카드를 누르면 이어짐)", skipped: "건너뜀" };
const REASON_TEXT = {
  not_asked: "요청에 없는 단계",
  unknown_tool: "할 수 없는 단계",
  cancelled: "취소",
  expired: "시간이 지남",
  limit: "이어하기 한도",
  previous_failed: "앞 단계 실패",
};

/** 사용자에게 보일 단계 상태 줄. */
export const planStatusLines = (plan, now = Date.now()) =>
  (plan?.steps || []).map((step) => {
    const why = step.status === "skipped" && REASON_TEXT[step.reason] ? `(${REASON_TEXT[step.reason]})` : "";
    const status = stepStatus(step, now);
    return `${step.n}. ${step.purpose}: ${STATUS_TEXT[status] || status}${why}`;
  });

/** 화면에 보일 단계. 모델이 적은 quote와 도구 이름, 카드 id는 싣지 않는다. */
export const publicSteps = (plan, now = Date.now()) =>
  (plan?.steps || []).map((step) => ({
    n: step.n,
    purpose: step.purpose,
    status: stepStatus(step, now),
    ...(step.reason ? { reason: step.reason } : {}),
  }));
