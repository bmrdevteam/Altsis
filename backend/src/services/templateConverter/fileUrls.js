/**
 * 글 안에 박힌 파일 주소를 비우는 한 곳(#2822). 보드 문서의 본문과 보드 활동의 안내 칸이 함께 쓴다.
 * DB를 읽거나 쓰지 않는다.
 */

/**
 * 본문에 박힌 파일 주소: 서버의 파일 보기 주소(…/api/posts/file/view?key=학원/posts/…)와 S3 주소(서명 포함).
 * 주소에 학원 아이디와 파일 키가 들어 있고, 파일 보기 주소는 로그인 없이 열린다 — 학원 밖으로 나가는 본문에 두지 않는다.
 */
const FILE_URL = /(?:https?:\/\/[^\s"'()<>]*)?\/api\/posts\/file\/view\?[^\s"'()<>]*|https?:\/\/[^\s"'()<>/]*\.amazonaws\.com\/[^\s"'()<>]*/gi;

/**
 * 글 안의 파일 주소를 비운다. 그림 자리(`![설명]()`, `<img src="">`)는 남아, 받는 사람이 그림을 다시 넣을 곳을 안다.
 * 밖의 주소(다른 사이트의 그림·링크)와 본문에 통째로 든 그림(data:)은 그대로 둔다.
 * @param {unknown} text
 * @returns {unknown} 글이 아니면 그대로
 */
export const withoutFileUrls = (text) => (typeof text === "string" ? text.replace(FILE_URL, "") : text);

/** 글 안에 박힌 파일 주소의 수 */
export const countFileUrls = (text) => (typeof text === "string" ? (text.match(FILE_URL) ?? []).length : 0);
