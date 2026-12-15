/**
 * 사용자가 이름을 말한 보드의 주소(#1189 17라운드).
 *
 * 「Altsis 개발팀 보드 주소(링크)를 알려 줘」는 학사 검색이 보드 행을 잡지 못하면 「사이드바 보드 메뉴에서 찾으세요」로
 * 끝났다. 같은 대화의 목록 질의는 주소를 맞게 냈다. 주소는 내가 볼 수 있는 보드의 id로 정해지는 값이라 SQL에 맡기지 않는다:
 * 주소를 묻는 말에 내가 구성원인 보드 이름이 그대로 들어 있으면 그 보드의 바로가기와 주소를 코드가 준다.
 */

import { loadReadableBoards } from "./boardPosts.js";
import { boardLabel } from "./boardTargets.js";

const ADDRESS_WORDS = ["주소", "링크", "url", "경로", "바로가기"];
const MAX = 3;
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/** 주소·링크를 묻는 말인가. */
export const asksAddress = (text) => {
  const flat = squash(text);
  return ADDRESS_WORDS.some((word) => flat.includes(word));
};

/**
 * @returns {Promise<{ links: object[], facts: string[] } | null>} 주소를 묻지 않았거나 말한 보드가 없으면 null
 */
export const namedBoardAddresses = async (ctx, message) => {
  if (!asksAddress(message)) return null;
  const flat = squash(message);
  let readable = [];
  try {
    readable = (await loadReadableBoards(ctx)) || [];
  } catch {
    return null;
  }
  const named = readable
    .map((entry) => entry?.board || entry)
    .filter((board) => {
      const name = squash(boardLabel(board));
      return name.length >= 2 && flat.includes(name);
    })
    .slice(0, MAX);
  if (!named.length) return null;
  const path = (board) => `/boards/${String(board._id)}`;
  return {
    links: named.map((board) => ({ kind: "page", title: `「${boardLabel(board).slice(0, 30)}」 열기`, path: path(board) })),
    facts: named.map((board) => `「${boardLabel(board)}」 보드 주소: ${path(board)}`),
  };
};
