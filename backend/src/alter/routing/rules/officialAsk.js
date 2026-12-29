import { sentencesAbout } from "./filingAsk.js";

/** 바깥 기관에 보내는 공문을 써 달라는 말. 결재 양식에 내는 기안(intent.js writesFiling)과 달리 낼 양식을 찾지 않는다. */
const OFFICIAL_RE = /공문(?!서\s*(?:작성법|규칙|매뉴얼))/;
const WRITE_RE = /(작성|써|쓰|초안|만들|부탁|준비)/;
const ASK_RE = /(어떻게|무엇|뭐야|방법|규칙|알려)/;

export const writesOfficial = (message) => {
  const text = String(message || "");
  return OFFICIAL_RE.test(text) && WRITE_RE.test(text) && !ASK_RE.test(sentencesAbout(text, OFFICIAL_RE));
};
