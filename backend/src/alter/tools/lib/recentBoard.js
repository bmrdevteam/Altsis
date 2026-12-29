/**
 * "방금 만든 보드에 글 올려 줘"의 보드(#1376). 보드 이름 없이 이렇게 말하면 모델이 연 보드나 후보 목록으로 되묻고,
 * 카드가 있다고 답하기도 했다. 내가 쓸 수 있는 보드 중 가장 최근에 만든 보드가 하루 안에 생겼으면 그 보드다.
 * 새 말 규칙은 정규식이 아니라 말 목록으로 둔다. 도메인을 import하지 않는다.
 */

const squash = (text) => String(text || "").replace(/\s+/g, "");
const RECENT_WORDS = ["방금만든", "아까만든", "새로만든", "막만든", "지금만든", "방금생성한", "새로생성한", "방금만들었던", "아까만들었던"];
const DAY_MS = 24 * 60 * 60 * 1000;

/** 말이 "방금 만든 보드"처럼 새로 만든 보드를 가리키는가. */
export const saysJustMade = (text) => {
  const flat = squash(text);
  return RECENT_WORDS.some((word) => flat.includes(word));
};

/** 보드가 생긴 때(ms). createdAt이 없으면 ObjectId 앞 8자리. 수업 보드 자리(course:)는 0. */
export const boardBornAt = (board) => {
  const at = board?.createdAt ? new Date(board.createdAt).getTime() : NaN;
  if (Number.isFinite(at)) return at;
  const id = String(board?._id || "");
  return /^[a-f0-9]{24}$/i.test(id) ? parseInt(id.slice(0, 8), 16) * 1000 : 0;
};

/** 말이 새로 만든 보드를 가리키면 하루 안에 생긴 보드 중 가장 최근 것, 아니면 null. */
export const justMadeBoard = (boards, message, now = Date.now()) => {
  if (!saysJustMade(message)) return null;
  const fresh = (Array.isArray(boards) ? boards : [])
    .map((board) => ({ board, at: boardBornAt(board) }))
    .filter(({ at }) => at > 0 && now - at <= DAY_MS && at <= now + 60 * 1000)
    .sort((a, b) => b.at - a.at);
  return fresh[0]?.board || null;
};
