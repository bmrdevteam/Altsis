/**
 * AI 입출력 안전 필터
 * @description 개인정보 패턴 마스킹. 구현은 alter/core/safety.js.
 * 도메인 호출자는 이 경로를 유지한다. alter 안에서는 core를 직접 부른다.
 */

export { SENSITIVE_PATTERNS, maskSensitiveText, maskSensitiveObject } from "../alter/core/safety.js";
export { toPublicAlterError } from "../alter/core/errors.js";
// 가렸다 되돌린 이름 뒤의 조사(aiPrivacy.js). aiProvider가 읽는 길이라 가벼운 이 파일에 둔다.
export { particle } from "../alter/core/particle.js";
