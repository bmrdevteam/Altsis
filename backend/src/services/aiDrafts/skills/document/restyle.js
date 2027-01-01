/**
 * 열린 문서의 스타일만 바꿔 달라는 요청(2026-12-29 화면 시험).
 *
 * 왜: 다듬는 턴에는 스타일 칸(styled.js)을 보이지 않아, 「스타일만 단청으로 바꿔 줘」에 모델이 HTML 앱을 써냈고 그 답은 문서에 넣을 수
 * 없었다. 칸 규칙을 늘 붙이면 글만 고치는 턴까지 스타일로 답할 수 있다. 그래서 모델이 먼저 그런 요청인지 표시 하나로 답하고,
 * 그때만 칸 규칙을 보여 다시 묻는다.
 */
import { mergeTokenUsage } from "../../kernel/generation.js";
import { STYLED_SYSTEM, styledRule } from "./styled.js";

const MARK = "[[RESTYLE]]";
/** 칸에 담을 수 없어 옮기면 사라지는 것: 그림, 영상, 끼운 화면, 코드, 수식 */
const CANNOT_CARRY = /!\[|<(?:img|video|iframe|audio)\b|```|\$\$/i;
/** 모델에 다 보일 수 없는 긴 문서는 옮기다 잘린다 */
const MAX_CHARS = 8000;
const SHORT = 24;

/** 칸 규칙이 스타일을 고르게 하는 문맥 */
export const RESTYLING = Object.freeze({ docLook: "auto", docBase: null });

export const canRestyle = (current) => Boolean(current.trim()) && current.length <= MAX_CHARS && !CANNOT_CARRY.test(current);

export const RESTYLE_RULE = `

## 스타일만 바꾸는 요청
교사 요청이 글이 아니라 문서의 스타일, 디자인, 색, 분위기를 다른 것으로 바꾸라는 것이면 위 형식 대신 ${MARK} 한 줄만 출력하세요. 스타일을 유지하거나 빼라는 요청, 글을 고치라는 요청에는 쓰지 않습니다.`;

const AGAIN = `이제 현재 문서에 새 스타일을 입힙니다. 현재 문서의 글은 요청이 없는 한 한 글자도 바꾸거나 빼지 말고 차례대로 칸에 옮기고, [[번호]]와 제목 앞의 번호는 적지 마세요.`;

const asksRestyle = (text) => String(text || "").replace(/[\s`*]/g, "") === MARK;

/**
 * 모델을 부르고, 스타일만 바꾸는 요청이라고 답하면 칸 규칙을 보여 한 번 더 부른다.
 * @returns 모델 답. 스타일을 새로 입힌 답이면 restyled: true
 */
export const writeRestyled = async (run, args) => {
  const first = await run(args);
  if (!asksRestyle(first.text)) return first;
  const messages = [...args.messages, { role: "assistant", content: MARK }, { role: "user", content: `${AGAIN}${styledRule(RESTYLING, "create")}` }];
  const second = await run({ ...args, systemInstruction: `${args.systemInstruction}${STYLED_SYSTEM}`, messages });
  return { ...second, restyled: true, tokenUsage: mergeTokenUsage(first.tokenUsage, second.tokenUsage) };
};

/** 글자와 수만 */
const letters = (text) => String(text || "").replace(/\[\[\d+\]\]/g, "").replace(/<[^<>]*>|&\w+;/g, "").replace(/[^\p{L}\p{N}]/gu, "");

/** 스타일을 입히다 빠진 줄. 카드가 「뺀 것」으로 보인다 */
export const lostLines = (before, after) => {
  const kept = letters(after);
  return before
    .split(/\n|<br\s*\/?>|\|/i)
    .map((line) => line.replace(/\[\[\d+\]\]/g, "").replace(/^[\s#>*-]+(?:\d+[.)]\s*)?/, "").replace(/[*_]+/g, "").trim())
    .filter((line) => letters(line) && !kept.includes(letters(line)))
    .map((line) => (line.length > SHORT ? `${line.slice(0, SHORT)}…` : line));
};
