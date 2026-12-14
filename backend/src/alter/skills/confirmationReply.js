/**
 * 확인 카드를 누른 뒤 화면에 돌려줄 본문(POST /ai/alter/confirmations/:id).
 * plan은 카드에 걸린 남은 단계(#866)다. 화면은 plan.cardId로 다음 단계를 잇는다(useConfirmationResume).
 * 이 값을 빼면 카드를 눌러도 다음 단계가 시작되지 않는다.
 */
export const confirmationReply = (outcome = {}) => ({
  ok: true,
  applied: outcome.applied === true,
  cancelled: outcome.cancelled === true,
  ...(outcome.refresh ? { refresh: outcome.refresh } : {}),
  ...(outcome.links?.length ? { links: outcome.links } : {}),
  ...(outcome.plan ? { plan: outcome.plan } : {}),
  skill: outcome.skillId || null,
  message: outcome.text || "",
  draft: outcome.draft || null,
  review: outcome.review || null,
  images: outcome.images || [],
  confirmation: outcome.confirmation || null,
});
