/**
 * 보드 글 한 요청에 든 두 변경(#1377). "그 글 제목을 '…-수정'으로 바꾸고, 공개로 전환해 줘"가 공개 카드 하나로만 나와
 * 제목 바꾸기가 조용히 빠졌다. 공개·비공개와 제목·본문은 글 하나의 같은 저장(posts.update)이라 카드 하나에 함께 담는다.
 * 모델이 한쪽만 넣었으면 사용자 말에서 빠진 쪽을 코드가 채우고 카드에 적는다. 도메인을 import하지 않는다.
 */

import { quotedNames } from "../../core/quotedName.js";

const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const TITLE_WORDS = ["제목"];
const CHANGE_WORDS = ["바꿔", "바꾸", "변경", "수정", "고쳐"];

/**
 * 사용자가 이 글의 새 제목을 따옴표로 말했으면 그 제목. 말에 「제목」과 바꾸는 말이 있고, 지금 제목·보드 이름이 아닌
 * 따옴표 이름이 하나뿐일 때만. 아니면 "".
 */
export const askedTitle = (message, post, boardName = "") => {
  const flat = squash(message);
  if (!TITLE_WORDS.some((word) => flat.includes(word)) || !CHANGE_WORDS.some((word) => flat.includes(word))) return "";
  const known = [squash(post?.title), squash(boardName)];
  const fresh = [...new Set(quotedNames(message))].filter((name) => !known.includes(squash(name)));
  return fresh.length === 1 ? fresh[0] : "";
};

/** 공개·비공개 카드에 같이 담을 제목 바꾸기. 모델이 넣은 title, 없으면 사용자 말의 새 제목. */
export const retitleFor = (data, post, message, boardName) => {
  const title = String(data?.title || askedTitle(message, post, boardName) || "").trim();
  return title && title !== post?.title ? title : "";
};
