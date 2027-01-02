/**
 * 초안을 낸 턴에 「적용」 확인 카드를 붙인다(alterTurnHandler.js가 답을 저장하기 전에 부른다).
 */
import { attachApplyConfirmation } from "../alter/skills/dispatch.js";
import { SKILL_IDS } from "../services/aiSkills.js";

/** 적용할 때 확인 카드를 거치는 초안 스킬 */
const confirmOnApply = () =>
  new Set([
    SKILL_IDS.SYLLABUS_DRAFT,
    SKILL_IDS.EVALUATION_DRAFT,
    SKILL_IDS.ARCHIVE_DRAFT,
    SKILL_IDS.DOCUMENT_DRAFT,
    SKILL_IDS.DOCUMENT_REVIEW,
    SKILL_IDS.FORM_RESPONSE_DRAFT,
    SKILL_IDS.ACTIVITY_DRAFT,
    SKILL_IDS.FORM_DRAFT,
    SKILL_IDS.ASSESSMENT_GRADE,
  ]);

/** 초안이 있고 아직 카드가 없으면 result에 초안과 카드를 채운다. */
export const attachDraftCard = async ({ result, skill, user, message }) => {
  if (!confirmOnApply().has(skill) || !result?.draft || result.confirmation) return;
  const attached = await attachApplyConfirmation({
    academyId: user.academyId,
    actorId: user._id,
    skillId: skill,
    request: message,
    draft: result.draft,
    summary: result.text,
  });
  result.draft = attached.draft;
  result.confirmation = attached.confirmation;
};
