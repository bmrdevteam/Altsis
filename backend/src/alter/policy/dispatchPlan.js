/**
 * What a dispatch skill may do on this turn. 스킬 메타의 confirmation을 그대로 따른다.
 * - "both"(쓰기·비싼 초안): 실행 전에 확인 카드. 칩으로 고른 스킬은 before_execute, 아니면 propose_execute.
 * - "before_apply"·"none"(싼 초안): 바로 만든다. before_apply는 화면에 넣기 전 확인으로 되돌릴 수 있고, none은 초안 카드의 단추로 바로 넣는다.
 * 예전에는 싼 초안도 칩을 고르지 않으면 실행 전 제안 카드(propose)를 냈다. 사용자가 이미 "만들어 줘"라고 한 말에
 * 확인을 한 번 더 받는 셈이라 미리보기 없이 한 턴을 잃었다(2026-12-11 실제 모델 측정). 예전 propose 카드는 그대로 실행된다.
 */

import { resolveSkillMeta } from "../core/skillMeta.js";
import { evaluateSkillAccess } from "./skillGate.js";

const OPEN_CHIPS = new Set(["", "chat", "agent"]);

/** 실행 전에 확인할 스킬: 메타가 both를 요구하거나 쓰기·비싼 스킬. */
const costly = (meta) =>
  meta.confirmation === "both" || meta.kind === "write" || meta.costTier === "high";

/**
 * @param {{ actor?: object, flags?: object, chip?: object|null, capability?: object }} input
 */
export const planDispatch = ({ actor, flags, chip, capability } = {}) => {
  const access = evaluateSkillAccess({
    actor,
    flags,
    chip,
    capability,
    phase: "list",
  });
  if (access.decision !== "allow") return { ...access, executeNow: false, stage: null };
  const meta = resolveSkillMeta(capability || {});
  const chipId = String(chip?.id || "");
  const locked = Boolean(chipId) && !OPEN_CHIPS.has(chipId);
  const chosen = locked && chipId === meta.id;
  if (costly(meta)) {
    return {
      decision: "needs_confirmation",
      reasonCode: "CONFIRMATION_REQUIRED",
      userMessage: "",
      nextAction: "confirm",
      stage: chosen ? "before_execute" : "propose_execute",
      executeNow: false,
    };
  }
  return {
    decision: "allow",
    reasonCode: "ALLOW",
    userMessage: "",
    nextAction: null,
    stage: "execute",
    executeNow: true,
  };
};
