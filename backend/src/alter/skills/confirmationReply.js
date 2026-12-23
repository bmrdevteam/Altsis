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
  // 저장 뒤 다시 읽은 결과(#879): ok | failed | error | none. 다시 확인 응답이면 recheck가 true다.
  ...(outcome.check ? { check: outcome.check } : {}),
  ...(outcome.recheck ? { recheck: true } : {}),
  skill: outcome.skillId || null,
  message: outcome.text || "",
  // 결과 글의 종류와 값(다른 언어 화면용, core/say.js). 없으면 화면은 글 그대로 보인다.
  ...(outcome.said ? { said: outcome.said } : {}),
  draft: outcome.draft || null,
  review: outcome.review || null,
  images: outcome.images || [],
  confirmation: outcome.confirmation || null,
});
