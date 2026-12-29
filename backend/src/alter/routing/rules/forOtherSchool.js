/**
 * 다른 학교가 쓸 글을 부탁하는 말인가(「옆 학교 …이 해 보고 싶대. 그쪽에 줄 …」). 학원 안의 다른 학교 자료를 묻는 말은 tools/lib/otherSchool.js가 본다.
 * 「우리 학교 이름은 빼고」를 듣고 받을 학교 이름까지 빼고, 듣지 않은 그 학교의 학년을 앞 문서에서 옮겨 적었다(2026-12-28 chain2 ch-18d).
 */
import { KINDS } from "../../core/givenSchool.js";
import { quoteWith } from "../../core/particle.js";
import { asksForText } from "./givenNotes.js";

const THAT = "그";
const THERE = "그쪽";
const NEXT_DOOR = "옆";
const SCHOOL = "학교";
const SHORT = "중고초";
const CHANGE = "바꿔";
const MAKE = "만들어";
/** 줄여 부른 이름은 「…에서」가 붙거나 「옆 학교」 바로 뒤에 올 때만 이름이다. 「참여하고」·「냉장고에」를 학교로 읽지 않는다. */
const FROM = "에서";

const asksToMake = (message) => asksForText(message) || message.includes(CHANGE) || message.includes(MAKE);
const nameIn = (word, beside) => {
  const kind = Object.values(KINDS).find((one) => word.indexOf(one) >= 2);
  if (kind) return word.slice(0, word.indexOf(kind) + kind.length);
  const at = [...word].findIndex((letter, i) => i >= 2 && SHORT.includes(letter) && (beside || word.slice(i + 1) === FROM));
  return at < 0 ? "" : word.slice(0, at + 1);
};

/** 받을 학교의 이름. 「그 학교·그쪽」이라 하면서 학교 이름을 말했을 때만. 없으면 "". */
export const otherSchoolReader = (said) => {
  const message = String(said || "");
  const words = message.split(/\s+/).map((word) => word.replace(/[^\p{L}]/gu, ""));
  const points = words.some((word, i) => word.startsWith(THERE) || (word === THAT && words[i + 1]?.startsWith(SCHOOL)));
  if (!points || !asksToMake(message)) return "";
  return words.map((word, i) => nameIn(word, words[i - 2] === NEXT_DOOR && words[i - 1] === SCHOOL)).find(Boolean) || "";
};

export const otherSchoolReaderNote = (message) => {
  const name = otherSchoolReader(message);
  return name
    ? `이번 글은 다른 학교 「${name}」에서 쓸 글로 보입니다. 그렇다면 제목과 본문의 학교 이름을 ${quoteWith(name, "으로/로")} 적으세요. 우리 학교 이름을 빼 달라는 말은 받을 학교 이름까지 빼라는 말이 아닙니다. 앞 문서의 학년·인원·날짜·시설은 사용자가 같다고 했거나 새로 준 것만 옮기고, 그 학교의 것으로 듣지 못한 값은 「(학교에서 정함)」으로 두세요. 그대로 옮긴 값이 있으면 답에 한 줄로 알리세요.`
    : "";
};
