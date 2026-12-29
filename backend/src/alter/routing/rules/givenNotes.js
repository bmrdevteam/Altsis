/**
 * 관찰 메모를 이번 말에 적어 주고 평가 글을 써 달라는 말인가(#2850 재시험).
 * 「- 가온: …」처럼 이름을 붙인 줄은 core/givenItems.js가 본다. 이름 없이 한 학생의 메모만 줄이나 문장으로 적은 말은 거기 걸리지 않아
 * 수업 평가 입력 현황부터 읽고 세특 글 없이 끝났다. 메모라고 말했고, 부탁하는 문장을 뺀 조각이 둘 이상 남을 때만 맞다.
 */
import { givesMaterial } from "../../core/givenItems.js";
import { givesPeopleNotes } from "../../core/noteActions.js";
import { asksForWork } from "./asksForWork.js";

const NOTE_WORD_RE = /메모|관찰|특징|observ|notes?\b/i;
const WRITE_ASK_RE = /초안|작성|(?:써|쓰|적어)\s*(?:줘|주|달)|\b(?:write|draft)\b/i;
/** 글을 써 달라는 말인가(「메일 써 줘」·「초안 작성」). 정리·요약은 자료를 묻는 말일 수 있어 넣지 않는다. */
export const asksForText = (message) => WRITE_ASK_RE.test(String(message || ""));
const PIECE_SPLIT_RE = /\n|(?<=[.!?。])\s+|\s+(?=(?:\d+[.)]|[-*•·①-⑩])\s*\S)|[:：]\s+|,\s+/;
const PIECE_MIN = 8;

/** 부탁하는 문장을 뺀 조각들. */
const notePieces = (message) =>
  String(message || "")
    .split(PIECE_SPLIT_RE)
    .map((one) => one.replace(/^(?:\d+[.)]|[-*•·①-⑩])\s*/, "").trim())
    .filter((one) => one.length >= PIECE_MIN && !WRITE_ASK_RE.test(one));

/** @param {string} message 사용자의 이번 말 */
export const givesNotes = (message) => givesMaterial(message) || writesFromNotes(message) || (asksForText(message) && givesPeopleNotes(message));

/** 메모를 문장으로 적어 주고 글을 써 달라는 말. 글을 쓰는 데 학생·수업을 고를 까닭이 없다. */
export const writesFromNotes = (message) =>
  NOTE_WORD_RE.test(String(message || "")) && WRITE_ASK_RE.test(String(message || "")) && notePieces(message).length >= 2;

const INLINE_LINES = 3;
const INLINE_CHARS = 80;
const SENTENCE_END_RE = /\n|(?<=[.!?])\s+/;
const POINT = "점";
/** 「가람: 1~4번 모두 맞음, 5번 (1) 25 (2) 22.5」처럼 「점」 없이 문항 번호와 수로만 적은 것(2026-12-29 tc-grade-after-doc). */
const ITEM_NO = "번";
/** 「가온: 1~4번 맞고 5번은 28점. 나래: …22점.」처럼 점수를 줄을 나누지 않고 문장으로 적어 준 말(2026-12-29 tc-score-cap: 활동 이름만 되물음). */
const givesScores = (message) =>
  String(message || "").split(SENTENCE_END_RE).filter((one) => [POINT, ITEM_NO].some((word) => one.includes(word)) && (one.match(/\d+/g) || []).length >= 2 && !asksForWork(one) && !WRITE_ASK_RE.test(one)).length >= 2;

/**
 * 일할 자료를 이번 말에 여러 줄로 붙여 준 말인가(점수표, 학생 글, 문항). 「채점해 줘」·「결과 정리해 줘」라도 바탕은 붙여 준 자료라,
 * 학교 활동을 먼저 찾거나(없는 활동 이름을 물음) 계획 카드로 한 번 더 물을 까닭이 없다(2026-12-26 teacher 측정 tc-item-analysis·tc-grade-essays).
 * 시킬 일을 줄마다 적은 말(「1) 활동 만들고 2) 공지 올려 줘」)은 자료가 아니므로 시키는 줄은 세지 않는다.
 */
export const givesInline = (message) => {
  const lines = String(message || "").split("\n").map((line) => line.trim()).filter((line) => line && !asksForWork(line) && !WRITE_ASK_RE.test(line));
  return (lines.length >= INLINE_LINES && lines.join("").length >= INLINE_CHARS) || givesScores(message);
};

/**
 * 채점할 답을 이번 말에 준 말인가. 「가람: ③, ①, …. 나래: ③, ②, …」처럼 한 줄에 이어 적은 답은 givesInline이 보지 못해, 답에 다 쓴 점수표를
 * 되돌리고 보드 활동을 찾게 한 뒤 「활동 이름을 알려 주세요」로 끝냈다(2026-12-29 tc-tables-in-answer, 여섯 판 가운데 셋).
 */
const ANSWER_OF = /(?:^|[.\n)]|\s)\p{L}{1,8}\s*[:：]\s*\S/gu;
const MIN_ANSWERS = 3;
export const givesAnswers = (message) => givesInline(message) || (String(message || "").match(ANSWER_OF) || []).length >= MIN_ANSWERS;

const LATER_HEAD = "[나중에 한 말]";
/**
 * 앞에서 메모를 적어 주고 이번에는 그 글을 고치는 말만 한 대화의 메모: 처음 준 메모와 그 뒤 사용자의 말을 차례로 잇는다. 이번 말에 메모가
 * 있거나 앞에도 없으면 "". 대조가 메모를 준 턴에만 돌아, 「300자로 늘려 줘」에서 메모에 없는 일이 늘었다(2026-12-28 chain1 ch-25a·25c).
 */
export const earlierNotes = (message, history) => {
  if (givesNotes(message) || !Array.isArray(history)) return "";
  const said = history.filter((row) => row?.role === "user").map((row) => String(row.content || ""));
  const at = said.findLastIndex(givesNotes);
  return at < 0 ? "" : [said[at], ...[...said.slice(at + 1), String(message || "")].map((one) => `${LATER_HEAD} ${one}`)].join("\n");
};
