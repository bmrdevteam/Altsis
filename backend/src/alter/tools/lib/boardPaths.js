/**
 * 보드 활동 화면의 주소(학교 접두어는 링크 칩이 붙인다). 도구마다 주소를 따로 지어 응답 화면 단추가
 * 활동 편집 화면을 열었다(`?form=`을 씀, #2750). 응답 목록은 `?sheet=`, 쓰기는 `mode=respond`, 고치기는 `mode=edit`이다.
 */
import { openTitle } from "../../core/say.js";

const enc = (value) => encodeURIComponent(String(value));

/** 활동을 고치는 화면. */
export const activityEditPath = (boardId, formId) => `/boards/${enc(boardId)}?form=${enc(formId)}&mode=edit#활동`;
/** 활동에 응답을 쓰는 화면. */
export const activityRespondPath = (boardId, formId) => `/boards/${enc(boardId)}?form=${enc(formId)}&mode=respond#활동`;
/** 활동의 응답 목록(결재·채점·응답 요청 뒤에 보는 곳). */
export const activityResponsesPath = (boardId, formId) => `/boards/${enc(boardId)}?sheet=${enc(formId)}#활동`;

/** 응답 목록 바로가기 칩. 이름은 화면 언어로 바뀐다(say.link.openResponses). */
export const responsesLink = (boardId, formId, formTitle) => ({
  kind: "page",
  title: openTitle(formTitle, "openResponses"),
  path: activityResponsesPath(boardId, formId),
});
