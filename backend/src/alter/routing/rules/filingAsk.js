/** 이미 있는 양식에 낼 글(기안·신청서)을 써 달라는 말. 현황을 묻는 말과 가른다. No domain imports. */
import { tellsBoxes } from "../../core/charLimit.js";

const FILING_TOPIC_RE = /(기안|품의|신청서|결재|조퇴|결석|외출|조퇴서|사유서|체험학습|결석계|응답\s*(을|를)?\s*제출)/;
/**
 * 그 낱말이 든 문장만. 현황을 묻는 말인지는 그 문장으로 본다: 뒤에 적어 준 내용(「조명 쓰는 법을 알려 줄 분도」·「명단은 붙임으로」)의
 * 낱말 때문에 쓰기 요청을 묻는 말로 읽어, 공문이 공문 꼴 없이 나왔다(2026-12-26 teacher 9차 tc-draft-letter). 없으면 글 전체.
 */
export const sentencesAbout = (text, topic) => {
  const hits = String(text || "").split(/(?<=[.!?。])\s+|\n/).filter((one) => topic.test(one));
  return hits.length ? hits.join("\n") : String(text || "");
};

/**
 * 내보낼 글을 써 달라는 말. 「현장체험학습 가정통신문 써 줘」·「신청서 받는 안내문 만들어 줘」는 낼 양식이 아니라 문서다
 * (2026-12-27 skill 묶음 sk-letter-trip: 문서 칩이 거절했다). 「이 안내문 보고 신청서 써 줘」는 쓰는 것이 신청서라 들지 않는다.
 */
const NOTICE_OBJECT_RE = /(통신문|안내문|안내장|초대장|홈페이지)\s*(을|를|도)?\s*(하나|한\s*장|초안|새로)?\s*(을|를)?\s*(써|쓰|작성|만들|부탁|준비)/;

/** 무언가를 써서 내 달라는 말인가. 새 양식을 만들라는 말은 아니다. 무엇을 내는지는 보지 않는다(학교 양식 이름은 tools/lib/filingSeed.js가 맞춘다). */
export const asksToFile = (message) => {
  const text = String(message || "");
  if (/(양식|서식|활동|설문|퀴즈|보드|게시판)\s*(을|를)?\s*(새로\s*)?(만들|설계|디자인)/.test(text)) return false;
  return /(작성|써|쓰|올려|제출|만들|부탁|준비|(기안|품의)(?:\s*해|[^.!?\n]*문서로\s*정리)|내\s*(려|고|야|줘|주))/.test(text);
};

/** "조퇴 기안 써 줘"·「이 양식에 응답을 제출해 줘」(#1195)처럼 이미 있는 양식에 낼 글을 쓰는 요청이다. */
export const isFilingRequest = (message) => {
  const text = String(message || "");
  if (NOTICE_OBJECT_RE.test(text) && !/(기안|품의|결재)/.test(text)) return false;
  // 칸과 글자 수를 말로 준 공모 신청서는 학교 양식에 내는 글이 아니다. 도서관 공모 신청서를 관계없는 학생 활동에 채워 바로 내는 카드를 냈다(2027-01-01 mixB39).
  if (tellsBoxes(text) && !FILING_TOPIC_RE.test(text.replaceAll("신청서", ""))) return false;
  return FILING_TOPIC_RE.test(text) && asksToFile(text);
};

/**
 * 낼 양식의 글을 지금 써 달라는 말(규칙으로 응답 초안에 넘기는 기준). isFilingRequest보다 좁다:
 * 「결재 제출 현황」「결석계 안 낸 학생」처럼 결재·결석 낱말과 제출이 함께 나오는 읽기 요청은 넘기지 않는다.
 * 「결재할 것 보고 돌려보낼 말 써 줘」는 내는 쪽이 아니라 결재하는 쪽의 일이다(#3223 147묶음).
 */
export const writesFiling = (message) => {
  const text = String(message || "").replace(/붙임\s*목록/g, ""); // 「붙임 목록까지 써 줘」는 목록을 묻는 말이 아니다
  return (
    isFilingRequest(text) &&
    /(작성|써|쓰|초안|올려|만들|부탁|준비|(기안|품의)(?:\s*해|[^.!?\n]*문서로\s*정리))/.test(text) &&
    !/(현황|목록|명단|몇\s*(명|건|개)|누가|누구|안\s*(낸|쓴|한)|미제출|승인|반려|돌려보|알려)/.test(sentencesAbout(text, FILING_TOPIC_RE))
  );
};
