/** 활동의 문항 수. 안내 글(content)은 응답을 받지 않아 세지 않는다(서버 backend/src/utils/formQuestions.js와 같은 셈). */
export const countFormQuestions = (fields?: { type?: string }[]): number =>
  (fields || []).filter((field) => field && field.type !== "content").length;
