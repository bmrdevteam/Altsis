/**
 * Alter가 내놓는 화면 바로가기의 주소와 단추 글을 만드는 한 곳(#2750). No domain imports.
 *
 * 주소는 프런트가 여는 꼴 그대로다(학교 접두어는 링크 칩이 붙인다):
 * - 보드 `/boards/:id`, 글 `/boards/:id/post/:postId`
 * - 활동 고치기 `?form=<id>&mode=edit`, 응답 쓰기 `?form=<id>&mode=respond`, **응답 보기 `?sheet=<id>`**
 *   (`?form=<id>`만 주면 고칠 수 있는 사람에게는 고치기 화면이 열린다 — pages/boards/altBoard/AltBoardView.tsx)
 * - 수업 `/courses/<mentoring|created>/:id`, 학교 관리 탭 `/admin/schools/:id#탭`
 * 도구는 주소를 손으로 잇지 않고 여기 함수를 부른다(screenPaths.test.js가 지킨다). 활동 주소만 모았던 lib/boardPaths.js(#2758)는 여기로 합쳤다.
 */
import { openTitle } from "../../core/say.js";

const part = (value) => encodeURIComponent(String(value?._id ?? value ?? ""));

export const boardPath = (boardId) => `/boards/${part(boardId)}`;
export const postPath = (boardId, postId) => `${boardPath(boardId)}/post/${part(postId)}`;
const activityPath = (boardId, query) => `${boardPath(boardId)}?${query}#활동`;
/** 활동을 고치는 화면. */
export const editPath = (boardId, formId) => activityPath(boardId, `form=${part(formId)}&mode=edit`);
/** 활동에 응답을 쓰는 화면. */
export const respondPath = (boardId, formId) => activityPath(boardId, `form=${part(formId)}&mode=respond`);
/** 활동의 응답을 모아 보는 화면(결재·미제출 확인). */
export const responsesPath = (boardId, formId) => activityPath(boardId, `sheet=${part(formId)}`);
/** 수업 화면. list: 내가 맡은 수업 "mentoring", 내가 개설한 수업 "created". */
export const coursePath = (list, syllabusId) => `/courses/${list}/${part(syllabusId)}`;
/** 학교 관리 화면의 탭(탭 이름은 화면이 읽는 해시 그대로). query: 그 탭이 읽는 값(`item=…`). */
export const schoolTabPath = (schoolId, tab, query = "") => `/admin/schools/${part(schoolId)}${query ? `?${query}` : ""}#${tab}`;

/** 자료 하나(정보가 함께 열린다). */
export const materialPath = (itemId) => `/boards?item=${part(itemId)}#materials`;

/** 보드 목록(보드 만들기)과 관리자 양식 목록. 둘 다 템플릿을 고르는 자리가 있다. */
export const boardListPath = () => "/boards";
export const formListPath = () => "/admin/forms";

/** 바로가기 칩 하나. title은 say로 만든 글(openTitle·say.link.*)이어야 다른 언어 화면이 옮긴다. */
export const pageLink = (title, path) => ({ kind: "page", title, path });
/** 「○○ 응답 보기」 — 그 활동의 응답 화면을 연다. */
export const responsesLink = (formTitle, boardId, formId) => pageLink(openTitle(formTitle, "openResponses"), responsesPath(boardId, formId));
/** 결재할 응답 보기. 들어갈 수 없는 보드에서 온 결재(할 일의 outside)는 응답 번호를 실어 결재 창이 열리게 한다. */
export const approvalLink = (item) =>
  item.outside
    ? pageLink(openTitle(item.formTitle, "openResponses"), activityPath(item.boardId, `approval=${part(item.rowId)}`))
    : responsesLink(item.formTitle, item.boardId, item.formId);
