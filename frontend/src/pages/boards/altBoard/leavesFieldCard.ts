/** 화면 안에 있지만 고치던 항목의 일부로 보는 것: 항목 카드, 항목 더하기 줄, 팝업, 사람 찾기 목록 */
const KEEPS = "[data-field-card], [data-field-toolbar], [data-editor-popup], [data-user-search-dropdown]";

/**
 * 누른 곳이 고치던 항목을 떠난 것인지. 떠나면 그 항목 카드를 접는다.
 * 화면 위에 따로 뜬 층(Alter 창, 시트 메뉴처럼 body에 바로 그린 것)은 떠난 것이 아니다.
 * 접으면 그 항목에서 연 템플릿 창까지 닫혀 쓰던 것을 잃는다.
 */
const leavesFieldCard = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest("#root") && !target.closest(KEEPS);

export default leavesFieldCard;
