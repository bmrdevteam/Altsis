import { pageGoal } from "../../core/docLength.js";

/**
 * 앞 문서 안에 넣어 달라는 말인가. 「확인 퀴즈를 문서에 바로 붙여 줘」(#2917)는 넣을 자리를 말한 것이고,
 * 「기안 문서 초안을 결재 칸을 넣어서 만들어 줘」(#2861)는 새 문서를 부탁한 것이다.
 */
const INTO_DOC_RE = /(?:문서|수업안|계획안|계획서|안내문|통신문|보고서|회의록|기안문?|품의서|평가지|활동지)에(?:다가?|도)?\s(?:[^.!?\n]*\s)?(?:붙|덧붙|넣|추가)/;
export const asksIntoDoc = (message) => INTO_DOC_RE.test(String(message || ""));

/** 앞 문서 전체를 줄여 달라는 말. 「문장은 (더) 짧게」(문체)나 「가열판을 4대로 줄이고」·「전체 40분으로 줄여서」(값)는 아니다. */
const SHORTER_RE = /짧게\s*줄|(?<!(?:예산|금액|비용|인원|시간|수량)[을를은는도]?\s*)(?:절반|(?<!절)반)(?:으로|만큼)\s*(?:더\s*)?줄|[한두세]\s*(?:장|쪽|페이지)[^.!?\n]{0,12}줄[여이]|(?<!문장[은을도]\s*)더\s*짧게|\d\s*(?:장|쪽|페이지)[^.!?\n]{0,8}줄여|전체(?![^.!?\n]*\d\s*(?:분|시간|차시|명|원|회|주)(?:으?로|까지)?\s*(?:더\s*)?줄)[^.!?\n]*줄여/;
export const asksShorter = (message) => SHORTER_RE.test(String(message || ""));

const HALF = "반으로";
/** 「한 장으로 줄여 줘」인가. */
const toOnePage = (message) => {
  const [first] = String(message).match(SHORTER_RE)[0];
  return Number(first) === 1 || first === "한";
};
export const asksOnePage = (message) => asksShorter(message) && toOnePage(message);
/**
 * 줄여 달라는 정도: 「절반으로 줄여 줘」는 0.5, 정하지 않았으면 0.6. 절반으로 줄이라는 말에 17%만 줄이고 「절반 정도로 줄였다」고 했다(2026-12-28 chain1 ch-02b).
 * 「한 장으로」면 앞 문서가 몇 장인지에 맞춘다(pageGoal). 세 장 가까운 수업안을 여섯에 넷만 남기고 「한 장으로 줄였다」고 했다(2026-12-29 ch-14b).
 */
export const shortGoal = (message, prior = "") => {
  if (!asksShorter(message)) return 0.6;
  if (toOnePage(message)) return pageGoal(prior);
  return String(message).includes(HALF) ? 0.5 : 0.6;
};
