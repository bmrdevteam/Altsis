/**
 * 「양식」이 가리키는 것은 화면이 정한다(#1353 #1412).
 *
 * Altsis에는 양식이 두 가지다: 보드에 담긴 활동(AltForm: 신청서·설문·퀴즈)과 학교 관리자가 다루는 관리자 양식
 * (Form: 시간표·강의계획서·출력·문서 틀). 보드·활동 화면에서 「그 양식 삭제해 줘」「지금 연 양식 복사해 줘」는
 * 화면의 활동을 말하는데, 「양식」 낱말만 보고 관리자 양식 업무가 함께 열려 관리자 양식을 찾다가 「찾지 못함」,
 * 「관리자 양식 삭제는 하지 않습니다」로 답했다. 보드·활동 화면에서는 사용자가 관리자 양식을 분명히 말할 때만
 * 관리자 양식으로 읽는다.
 */

/** 보드·활동을 보여 주는 화면. 관리자 양식 편집기(form-editor)는 빼고 본다. */
const BOARD_SCREEN_TYPES = Object.freeze(["board", "activity", "form-response", "sheet", "board-chat"]);

/** 관리자 양식을 분명히 가리키는 말(띄어쓰기를 지우고 찾는다). */
export const ADMIN_FORM_WORDS = Object.freeze(["관리자양식", "관리자서식", "시간표양식", "강의계획서양식", "출력양식", "문서양식", "관리자화면"]);

const flat = (text) => String(text || "").replace(/\s+/g, "");

/** 지금 화면이 보드·활동 화면인가(보드 id가 있거나 보드 쪽 화면 종류). */
export const onBoardScreen = (pageContext) => {
  const page = pageContext && typeof pageContext === "object" ? pageContext : {};
  const pageType = String(page.pageType || "");
  if (pageType === "form-editor") return false;
  return Boolean(page.boardId) || BOARD_SCREEN_TYPES.includes(pageType);
};

/** 사용자 말이 관리자 양식을 분명히 말하는가. */
export const namesAdminForm = (message) => {
  const text = flat(message);
  return ADMIN_FORM_WORDS.some((word) => text.includes(word));
};

/** 보드·활동 화면에서 「양식」을 화면의 활동으로 읽어야 하는가(관리자 양식을 분명히 말하지 않았을 때). */
export const formMeansActivity = (pageContext, message) => onBoardScreen(pageContext) && !namesAdminForm(message);
