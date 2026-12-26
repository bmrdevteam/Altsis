/**
 * 새 아카데미를 만들 때 저장하는 요금 값.
 * 단가를 저장하지 않은 기존 아카데미는 entitlement.js의 TOKEN_UNIT_PRICE(10,000원)로 읽고 올리지 않는다.
 */

/** 10,000 Alt당 요금: AI 비용 10,000원 + 서비스 이용 비용 5,000원 */
export const NEW_ACADEMY_TOKEN_UNIT_PRICE = 15_000;

/** @param {object} [plans] 만들기 요청에 온 값(있으면 그것이 먼저다) */
export const newAcademyPlans = (plans) => ({
  ...plans,
  ctrl: { unitPrice: NEW_ACADEMY_TOKEN_UNIT_PRICE, ...plans?.ctrl },
});
