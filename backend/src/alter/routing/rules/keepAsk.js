/**
 * 그대로 두라는 말과 그대로 두었다는 말에서, 무엇을 두는지 말한 토막을 찾는다.
 * 「한 장으로 줄여 줘. 준비물이랑 시간은 빼지 말고」 → 「준비물이랑 시간은」. 그 이름이 문서의 어느 자리인지는 core/keptParts.js가 문서에서 찾는다.
 */
const AS_IS = "그대로";
const NOT_DROP = "빼지";
const NOT_TOUCH = "건드리지";
const NOT_CHANGE = "바꾸지";
const REST = "나머지";
const EXCEPT = "말고는";
const OUTSIDE = "외에";
/** 「A는 고치고 B는 그대로」의 A는 두라는 것이 아니다. 앞 일을 맺는 어미 뒤부터 본다. */
const TURN = "고";

const lastPart = (text) => {
  const words = text.split(/\s+/);
  const at = words.findLastIndex((word) => word.endsWith(TURN) || word.endsWith(","));
  return words.slice(at + 1).join(" ");
};
const partsBefore = (text, marks) =>
  String(text || "")
    .split(/(?<=[.!?。])\s+|\n+/)
    .flatMap((sentence) => marks.filter((mark) => sentence.includes(mark)).map((mark) => lastPart(sentence.slice(0, sentence.indexOf(mark)).trim())))
    .filter((part) => part && ![REST, EXCEPT, OUTSIDE].some((word) => part.includes(word)));

/** 요청에서 그대로 두라고 한 것을 말한 토막들 */
export const askedToKeep = (message) => partsBefore(message, [AS_IS, NOT_DROP, NOT_TOUCH, NOT_CHANGE]);
/** 답에서 그대로 두었다고 한 것을 말한 토막들 */
export const saidKept = (answer) => partsBefore(answer, [AS_IS]);
