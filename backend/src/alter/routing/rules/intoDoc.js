/**
 * 앞 문서 안에 넣어 달라는 말인가. 「확인 퀴즈를 문서에 바로 붙여 줘」(#2917)는 넣을 자리를 말한 것이고,
 * 「기안 문서 초안을 결재 칸을 넣어서 만들어 줘」(#2861)는 새 문서를 부탁한 것이다.
 */
const INTO_DOC_RE = /(?:문서|수업안|계획안|계획서|안내문|통신문|보고서|회의록|기안문?|품의서|평가지|활동지)에(?:다가?|도)?\s(?:[^.!?\n]*\s)?(?:붙|덧붙|넣|추가)/;
export const asksIntoDoc = (message) => INTO_DOC_RE.test(String(message || ""));

/** 앞 문서 전체를 줄여 달라는 말. 「문장은 짧게」(문체)나 「가열판을 4대로 줄이고」(값)는 아니다. */
const SHORTER_RE = /짧게\s*줄|전체[^.!?\n]*줄여/;
export const asksShorter = (message) => SHORTER_RE.test(String(message || ""));
