/**
 * 남은 단계 이어 하기(#866 2차)의 서버 쪽 입구. 화면은 계획이 있는 카드 id만 보낸다(POST /ai/alter 본문 resume).
 * 메시지는 서버가 카드에 저장해 둔 값으로 만든다(core/stepResume.js resumeMessage). 화면이 보낸 message는 쓰지 않는다.
 * 같은 사용자·같은 학기·같은 대화의 카드만 잇고, 단계 하나를 맡는 일은 저장소가 한 번의 갱신으로 정한다.
 * 도메인을 import하지 않는다.
 */

import { AlterError } from "../core/errors.js";
import { planHead, planStatusLines } from "../core/stepPlan.js";
import { claimNext, finishTurn, inProgress, resumeLabel, resumeMessage, serverWriteTurn } from "../core/stepResume.js";
import { publicPlan } from "../tools/lib/planRedeem.js";
import { loadRecord, setPlan, swapPlan } from "./confirmationStore.js";

const CARD_ID_RE = /^[a-f0-9]{32}$/;

/** 계획을 건 카드가 저장한 쓰기들. 이어 하는 턴이 같은 저장을 다시 하지 않게 견준다(#1176 #1177). */
const savedItems = (record) => {
  const items = record?.payload?.items;
  if (Array.isArray(items)) return items.map((one) => ({ toolName: String(one?.toolName || ""), input: one?.input || {} }));
  return record?.payload?.input ? [{ toolName: String(record.skillId || ""), input: record.payload.input }] : [];
};

/** 본문의 resume 값. 없으면 null, 모양이 틀리면 AlterError. */
export const resumeCardId = (body) => {
  const resume = body?.resume;
  if (resume == null) return null;
  const cardId = resume && typeof resume === "object" ? String(resume.cardId || "") : "";
  if (!CARD_ID_RE.test(cardId)) throw new AlterError("INVALID_INPUT", 400, "이어 할 카드 id가 올바르지 않습니다.");
  return cardId;
};

/**
 * 다음 단계를 맡고, 그 단계를 할 턴의 메시지와 쓰기 상태를 만든다.
 * @returns {Promise<{ cardId: string, n: number, message: string, label: string, writeTurn: object }>}
 */
export const prepareResume = async ({ academyId, userId, cardId, seasonId, conversationId, now = Date.now() }) => {
  const record = await loadRecord(academyId, cardId);
  const plan = record?.payload?.plan;
  if (!plan || String(record.actorId) !== String(userId)) {
    throw new AlterError("NOT_FOUND", 404, "이어 할 단계를 찾지 못했습니다.");
  }
  if (String(record.payload?.seasonId || "") !== String(seasonId || "")) {
    throw new AlterError("FORBIDDEN", 403, "다른 학기에서 만든 단계라 이어 하지 않습니다.");
  }
  if (record.conversationId && String(record.conversationId) !== String(conversationId || "")) {
    throw new AlterError("FORBIDDEN", 403, "다른 대화에서 만든 단계라 이어 하지 않습니다.");
  }
  if (inProgress(plan, now)) throw new AlterError("PLAN_BUSY", 409, "이 단계를 이미 이어 하고 있습니다.");
  const claimed = claimNext(plan, now);
  const awaiting = !claimed && plan.state === "open" ? planHead(plan, now).awaiting : null;
  if (awaiting) {
    throw new AlterError(
      "PLAN_AWAITING",
      409,
      `${awaiting.n}단계(${awaiting.purpose})는 확인 카드를 기다리고 있습니다. 그 대화에서 카드를 누르면 다음 단계로 이어집니다.`,
    );
  }
  if (!claimed) {
    throw new AlterError("PLAN_DONE", 409, ["이어 할 단계가 없습니다.", ...planStatusLines(plan)].join("\n"));
  }
  if (!(await swapPlan(academyId, cardId, claimed.expected, claimed.plan))) {
    throw new AlterError("PLAN_BUSY", 409, "이 단계를 이미 이어 하고 있습니다.");
  }
  return {
    cardId,
    n: claimed.step.n,
    message: resumeMessage({ request: record.request, plan: claimed.plan, step: claimed.step }),
    label: resumeLabel({ plan: claimed.plan, step: claimed.step }),
    writeTurn: serverWriteTurn(
      { cardId, n: claimed.step.n },
      { stepKind: claimed.step.kind, homeItems: savedItems(record), planSaved: claimed.plan.saved || null },
    ),
  };
};

/**
 * 이어 한 턴이 끝난 뒤 단계 상태를 적는다. 카드를 냈으면 그 카드를 누를 때 적는다.
 * 화면에 보일 계획을 돌려준다. 기다리는 단계가 남았으면 화면이 같은 카드 id로 다음 단계를 잇는다.
 */
export const finishResume = async ({ academyId, resume, ok }) => {
  const record = await loadRecord(academyId, resume.cardId);
  const plan = record?.payload?.plan;
  if (!plan || plan.current !== resume.n) return null;
  const issued = !!resume.writeTurn?.issued;
  const card = issued && resume.writeTurn.cardId ? await loadRecord(academyId, String(resume.writeTurn.cardId)) : null;
  const next = finishTurn(plan, resume.n, { issued, ok, card, same: !!resume.writeTurn?.same });
  if (next !== plan) await setPlan(academyId, resume.cardId, next);
  return publicPlan({ plan: next, cardId: resume.cardId });
};
