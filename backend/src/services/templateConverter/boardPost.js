/**
 * 보드 문서 변환기(#2822). 보드 복제·문서 템플릿·보드 템플릿(과 보드 파일)이 문서를 옮겨 적는 한 곳이다.
 *
 *   저장된 문서 ──exportBoardPost(쓰임)──▶ 옮길 모양 ──importBoardPost──▶ 새 문서에 넣을 값
 *
 * | 항목 | 복제(clone) | 템플릿·파일(template) |
 * | :--- | :--- | :--- |
 * | 제목, 본문, 고정 | 그대로 | 그대로 |
 * | 본문 속 그림(파일 보기 주소·S3 주소) | 그대로 | 주소를 비운다(그림 자리는 남는다) |
 * | 분류 | 빼기(복제가 옮기지 않던 것) | 그대로 |
 * | 읽기 범위(대상 사람) | 그대로 | 빼기 — 읽기 범위는 사람을 골라 정하는 것이라(역할만으로는 저장되지 않는다) 사람을 빼면 남는 것이 없다 |
 * | 첨부 파일 | 그대로 | 빼기 |
 * | 시트·홈페이지로 만든 문서의 원본(services/postSource.js) | 그대로 | 빼기 — 본문에 뽑아 둔 글만 남는 문서가 된다 |
 * | 작성자, 옛 대상 지정, 조회수, 댓글, 읽음 기록, 설문과 응답, 비공개 여부 | 빼기 | 빼기 |
 *
 * 받은 문서는 늘 비공개(초안)이고 작성자는 받는 사람이다(만드는 쪽이 넣는다). DB를 읽거나 쓰지 않는다.
 */
import { converterError } from "./boardActivity.js";
import { withoutFileUrls } from "./fileUrls.js";

const CARRIES = Object.freeze({
  clone: { people: true, files: true, category: false },
  template: { people: false, files: false, category: true },
});
export const BOARD_POST_PURPOSES = Object.freeze(Object.keys(CARRIES));

/** 문서 하나의 상한(모델에는 상한이 없다. 템플릿 본문 전체의 상한은 저장소가 따로 본다). */
export const BOARD_POST_LIMITS = Object.freeze({ title: 300, content: 2 * 1024 * 1024, category: 60 });

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const plainOf = (value) => JSON.parse(JSON.stringify(value ?? null));

/**
 * 저장된 문서를 옮길 모양으로.
 * @param {object} post Post 문서 또는 lean 객체
 * @param {"clone"|"template"} purpose
 * @returns {{ title: string, content: string, isPinned: boolean, category?: string, permissionRead?: object, attachments?: object[] }}
 */
export const exportBoardPost = (post, purpose) => {
  const carries = CARRIES[purpose];
  if (!carries) throw converterError("UNKNOWN_PURPOSE");
  const source = plainOf(post);
  if (!isRecord(source)) throw converterError("INVALID_POST");
  const content = typeof source.content === "string" ? source.content : "";
  const exported = {
    title: typeof source.title === "string" ? source.title : "",
    content: carries.files ? content : withoutFileUrls(content),
    isPinned: source.isPinned === true,
  };
  if (carries.category && typeof source.category === "string" && source.category.trim()) exported.category = source.category.trim();
  if (carries.people && isRecord(source.permissionRead)) exported.permissionRead = source.permissionRead;
  if (carries.files) exported.attachments = Array.isArray(source.attachments) ? source.attachments : [];
  if (carries.files && isRecord(source.docSource)) exported.docSource = source.docSource;
  return exported;
};

/**
 * 옮길 모양을 새 문서에 넣을 값으로. 모르는 키는 버린다.
 * 파일에 적힌 사람·첨부·파일 주소는 받지 않는다(받는 학원의 것인지 알 수 없다). 복제(trusted)는 같은 학원이라 그대로 받는다.
 * @param {object} portable
 * @param {{ trusted?: boolean }} [options]
 * @returns {{ title: string, content: string, isPinned: boolean, category?: string, permissionRead?: object, attachments: object[] }}
 * @throws 변환기 오류(INVALID_POST)
 */
export const importBoardPost = (portable, options = {}) => {
  if (!isRecord(portable)) throw converterError("INVALID_POST");
  const trusted = options.trusted === true;
  const { title, content } = portable;
  if (typeof title !== "string" || typeof content !== "string") throw converterError("INVALID_POST");
  if (!trusted && (!title.trim() || !content || title.length > BOARD_POST_LIMITS.title || content.length > BOARD_POST_LIMITS.content)) throw converterError("INVALID_POST");
  const values = { title, content: trusted ? content : withoutFileUrls(content), isPinned: portable.isPinned === true, attachments: [] };
  if (typeof portable.category === "string" && portable.category.trim()) values.category = portable.category.trim().slice(0, BOARD_POST_LIMITS.category);
  if (trusted && isRecord(portable.permissionRead)) values.permissionRead = portable.permissionRead;
  if (trusted && Array.isArray(portable.attachments)) values.attachments = portable.attachments;
  if (trusted && isRecord(portable.docSource)) values.docSource = portable.docSource;
  return values;
};
