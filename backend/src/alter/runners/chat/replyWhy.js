/**
 * 스킬이 맡지 않은 까닭에 모델이 답을 끝내지 못한 까닭(한도·거절)을 붙인다.
 * 거절된 답은 빈 글이라 「넘김」과 같아 보였다. 활동 스킬은 그래서 한 번도 일을 맡지 못했는데 까닭이 남지 않았다(2026-12-30 측정).
 */
export const replyWhy = (why, reply) => [why, reply?.finish].filter(Boolean).join(":");
