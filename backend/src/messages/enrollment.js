/**
 * 수강신청 대상 확인(services/enrollmentAccess.js)이 보내는 문구 상수.
 * messages/index.js와 같은 규칙: 화면(frontend/src/hooks/_message.ts)과 Alter(alter/tools/lib/controllerCall.js)가 사람 말로 옮긴다.
 */

/**
 * @tag 409 Conflict
 *
 * @alias SEASON_NOT_ACTIVATED
 * @description 닫힌(활성화되지 않은) 학기라 수강신청할 수 없음
 *
 * @memberof APIs._MESSAGE
 */
export const SEASON_NOT_ACTIVATED = "SEASON_NOT_ACTIVATED";

/**
 * @tag 409 Conflict
 *
 * @alias REGISTRATION_SEASON_MISMATCH
 * @description 등록이 수업과 다른 학기·학교의 것임
 *
 * @memberof APIs._MESSAGE
 */
export const REGISTRATION_SEASON_MISMATCH = "REGISTRATION_SEASON_MISMATCH";
