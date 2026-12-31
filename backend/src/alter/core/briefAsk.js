/**
 * 「짧게」「한 줄로」가 글 전체를 두고 한 말인지, 그 안의 한 부분을 두고 한 말인지 가른다(#3223 140묶음).
 * 「가정통신문 써 줘. 문의처는 과학부 김 교사 한 줄로」를 글 전체로 읽어 문서 스킬이 맡지 않고 갖출 항목도 챙기지 않았다.
 */
const TOPIC_ENDS = ["은", "는"];
/** 문서 전체를 가리키는 말. 「내용은 세 줄로」는 글 전체를 짧게 쓰라는 말이다. */
const WHOLE_WORDS = "글은 답은 내용은 전체는 문자는 공지는 안내는 분량은 길이는";

const aboutPart = (before, namesDoc) =>
  before.split(" ").some((word) => word.length > 2 && TOPIC_ENDS.some((end) => word.endsWith(end)) && !WHOLE_WORDS.includes(word) && !namesDoc(word));

/**
 * @param {string} request
 * @param {{ brief: RegExp, namesDoc: (text: string) => boolean }} rules brief: 짧게 쓰라는 말, namesDoc: 문서 종류를 말했는가
 */
export const asksBrief = (request, { brief, namesDoc }) => {
  const [first, ...rest] = String(request || "").split(/[.!?\n]+\s*/);
  const named = namesDoc(first);
  return brief.test(first) || rest.some((line) => brief.test(line) && !(named && aboutPart(line.slice(0, line.search(brief)), namesDoc)));
};
