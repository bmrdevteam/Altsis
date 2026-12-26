/**
 * 관찰 메모를 이번 말에 적어 주고 평가 글을 써 달라는 말인가(#2850 재시험).
 * 「- 가온: …」처럼 이름을 붙인 줄은 core/givenItems.js가 본다. 이름 없이 한 학생의 메모만 줄이나 문장으로 적은 말은 거기 걸리지 않아
 * 수업 평가 입력 현황부터 읽고 세특 글 없이 끝났다. 메모라고 말했고, 부탁하는 문장을 뺀 조각이 둘 이상 남을 때만 맞다.
 */
import { givesMaterial } from "../../core/givenItems.js";

const NOTE_WORD_RE = /메모|관찰|특징|observ|notes?\b/i;
const WRITE_ASK_RE = /초안|작성|(?:써|쓰|적어)\s*(?:줘|주|달)|\b(?:write|draft)\b/i;
const PIECE_SPLIT_RE = /\n|(?<=[.!?。])\s+|\s+(?=(?:\d+[.)]|[-*•·①-⑩])\s*\S)|[:：]\s+|,\s+/;
const PIECE_MIN = 8;

/** 부탁하는 문장을 뺀 조각들. */
const notePieces = (message) =>
  String(message || "")
    .split(PIECE_SPLIT_RE)
    .map((one) => one.replace(/^(?:\d+[.)]|[-*•·①-⑩])\s*/, "").trim())
    .filter((one) => one.length >= PIECE_MIN && !WRITE_ASK_RE.test(one));

/** @param {string} message 사용자의 이번 말 */
export const givesNotes = (message) =>
  givesMaterial(message) || (NOTE_WORD_RE.test(String(message || "")) && WRITE_ASK_RE.test(String(message || "")) && notePieces(message).length >= 2);
