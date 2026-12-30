/**
 * 관찰 메모의 줄임 명사형(「-ㅁ」)이 어떤 동작인지 코드로 풀어 준다. No domain imports.
 * 모델은 짧은 명사형을 비슷한 다른 동작으로 바꿔 썼고, 풀어 읽으라는 말만으로는 되풀이됐다(2026-12-26 teacher 9~11차 tc-record-thin).
 * 끝 글자의 받침 ㅁ을 ㄴ으로 바꾸면 뜻이 드러난다(닫음 → 닫은, 만듦 → 만든). 맞춤법이 틀린 명사형도 같게 풀린다.
 * 풀이를 「…한 것」으로 끝맺어 주었더니 글의 문장이 모두 「…한 것.」으로 끝났다(teacher 12차). 그래서 꾸미는 꼴까지만 적고 말끝은 따로 말한다.
 */
import { sentenceCount, sentencesAsked } from "./docLength.js";

const FIRST = 0xac00;
const LAST = 0xd7a3;
const FINALS = 28;
const FINAL_N = 4;
const FINAL_LM = 10;
const FINAL_M = 16;
const PIECE = /[\n.,;]/;
const LEAD = /^[^:]{1,12}:\s*/;
const MAX = 12;
const STATES = "있없";

/** 명사형 낱말을 꾸미는 꼴로(「봄」 → 「본」). 명사형이 아니면 빈 글. */
export const opened = (word) => {
  const code = word.charCodeAt(word.length - 1);
  const before = word.at(-2) || "";
  if (!(code >= FIRST && code <= LAST) || (before && (STATES.includes(before) || /\d/.test(before)))) return ""; // 「84점」은 동작이 아니다
  const final = (code - FIRST) % FINALS;
  return final === FINAL_M || final === FINAL_LM ? word.slice(0, -1) + String.fromCharCode(code - final + FINAL_N) : "";
};

/** @returns {{ said: string, means: string }[]} */
export const noteActions = (message) =>
  String(message || "").split(PIECE).flatMap((piece) => {
    const said = piece.trim().replace(/^[-*•]\s*/, "").replace(LEAD, "").trim();
    const words = said.split(/\s+/);
    const means = words.length > 1 && !said.includes("~") ? opened(words.at(-1)) : ""; // 「~함」은 메모가 아니라 말끝을 정한 말
    return means ? [{ said, means: [...words.slice(0, -1), means].join(" ") }] : [];
  }).slice(0, MAX);

/** @returns {string} 모델에게 줄 줄들. 없으면 빈 글 */
export const noteActionLines = (message) => noteActions(message).map((one) => `- 「${one.said}」: ${one.means} 동작`).join("\n");

/**
 * 글을 쓰는 모델에게만 주는 말(대조하는 검사기에는 주지 않는다). 동작을 바꾸지 말라고만 하자 메모를 그대로 옮기기만 해
 * 250자쯤이던 글이 160자로 줄었다(2026-12-26 teacher 11~14차 tc-record-thin). 그래서 풀어 써도 되는 것을 함께 말한다.
 */
const NOTE_FILL =
  "학생을 평가하거나 기록하는 글이면(경위서·회의록·결과 보고서는 아닙니다) 메모를 옮겨 적는 데서 멈추지 말고, 일마다 그 일이 보여 주는 태도·노력·달라진 점을 이어 써서 말한 분량에 맞추세요. 메모에 없는 일이나 능력은 더하지 마세요. 메모가 한두 가지뿐이라 모자란 학생만 짧게 쓰고, 무엇을 더 알려 주면 되는지 답 끝에 한 번만 적으세요. 글자 수는 세어 적지 마세요. 저장할 수 있는지는 묻지 않았으면 말하지 말고 글부터 쓰세요.";
/** 분량을 말한 부탁에는 셀 수 있는 틀을 준다. 「분량에 맞추라」만으로는 같은 부탁에 83~230자로 들쭉날쭉했다(2026-12-26 of-record-notes 7번). */
const TWO_EACH = "메모 한 가지마다 두 문장을 쓰세요: 한 일을 말하는 문장, 그 일이 보여 주는 태도·노력·달라진 점을 말하는 문장.";
/** 메모 한 가지로 쓸 수 있는 문장 수. 이보다 늘리면 없는 일을 지어낸다. */
export const PER_NOTE = 3;
const NOTE_LINE = /^\s*[-*•]?\s*([^\s:：][^:：]{0,11})[:：]\s*(\S.*)$/;
export const peopleNotes = (message) =>
  String(message || "").split("\n").map((line) => NOTE_LINE.exec(line)).filter(Boolean).map(([, name, notes]) => ({ name: name.trim(), count: notes.split(PIECE).filter((one) => one.trim()).length }));
/** 「도래: 친구랑 잘 지냄」처럼 사람마다 한 줄씩, 짧은 명사형으로 적어 준 메모인가. 글머리표와 「메모」라는 말이 없어도 된다(2026-12-28 chain1 ch-25c). */
export const givesPeopleNotes = (message) => peopleNotes(message).length >= 2 && noteActions(message).length >= 2;
/**
 * 사람마다 메모가 몇 가지이고 몇 문장을 쓸지 센 줄. 「문장 8개쯤」과 「한 가지에 두 문장」만 말하자 40번 잰 답이 평균 5문장,
 * 300자 부탁에 170~280자였다(2026-12-28 teacher 23차까지의 tc-record-thin).
 */
export const sentencePlan = (message) => {
  const total = sentenceCount(message);
  const people = peopleNotes(message);
  if (!total || people.length < 2) return "";
  const lines = people.map(({ name, count }) => {
    const size = Math.min(total, count * PER_NOTE);
    return `- ${name}: 메모 ${count}가지, 문장 ${size}개${size < total ? "까지만(메모가 모자람)" : ""}`;
  });
  return `메모 한 가지마다 두세 문장으로, 한 일과 그 일이 보여 주는 태도·노력·달라진 점을 나눠 쓰세요. 사람마다 쓸 문장 수는 코드가 셌습니다(답에는 적지 마세요).\n${lines.join("\n")}`;
};
export const noteFill = (message) => {
  const size = sentencesAsked(message);
  return [NOTE_FILL, size && `${size} ${sentencePlan(message) || TWO_EACH}`].filter(Boolean).join(" ");
};

/** 앞 턴의 메모로 쓴 글을 고치는 턴에 주는 말. */
export const EARLIER_NOTES =
  "앞에서 받은 메모로 쓴 글을 고치는 말이면, 바꾸라는 곳만 바꾸고 나머지 문장은 빼거나 줄이지 말고 그대로 두세요. 글의 바탕은 사용자가 준 메모와 나중에 한 말뿐입니다. 늘려 달라고 해도 메모에 없는 일·성격·능력을 더하지 마세요. 메모 한 가지로는 두세 문장까지만 쓰고, 그래도 모자라면 어떤 사실을 더 알려 주면 되는지 답 끝에 한 번 물으세요.";

/** 풀이의 꼴이 글의 말끝으로 새지 않게 함께 주는 말 */
export const NOTE_ENDING = "풀이는 뜻만 알려 줍니다. 풀이의 말끝을 글에 옮기지 말고, 명사형으로 끝내라는 말이 있으면 문장을 「~함」·「~임」·「~음」으로 끝내세요.";
