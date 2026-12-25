/** 채점 요청 말 판정(gradingTarget.js). 「다시·덮어」가 있으면 이미 채운 초안도 덮어쓴다. */
export const wantsRegrade = (text) => /(다시|덮어)/.test(String(text || ""));
