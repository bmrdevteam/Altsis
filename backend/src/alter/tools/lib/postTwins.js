/**
 * 같은 보드에 제목이 같은 글이 여럿이면 카드의 글 이름 뒤에 어느 글인지 붙인다(지금 연 글 · 올린 시각 · 본문 앞부분).
 * 2026-12-19 피클 #2146: 같은 제목 「63R 글」 두 개 중 연 글에 댓글을 달라고 했는데 카드는 「63R 글」뿐이라
 * 다른 글로 가도 사용자가 카드에서 알아챌 수 없었다. 글을 고르는 곳(chooseReadablePost·choosePost)이 표시해 두고,
 * 카드 문장을 짓는 도구는 twinTail로 읽는다.
 */
import { seoulParts } from "./wallTime.js";

const tails = new WeakMap();
const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const lead = (text) => {
  const line = String(text || "").replace(/[#>*`_|]+/g, "").replace(/\s+/g, " ").trim();
  return line.length > 20 ? `${line.slice(0, 20)}…` : line;
};

/** 고른 글(chosen)과 같은 제목의 다른 글이 posts에 있으면 구분 꼬리를 표시해 둔다. */
export const markTwins = (chosen, posts, openId = "", zone = undefined) => {
  if (!chosen?.title) return;
  const same = (posts || []).filter((post) => squash(post?.title) === squash(chosen.title) && idText(post) !== idText(chosen));
  if (!same.length) return;
  const at = chosen.createdAt ? seoulParts(new Date(chosen.createdAt), zone) : null;
  const when = at ? `${Number(at.date.slice(5, 7))}월 ${Number(at.date.slice(8, 10))}일 ${at.time} 올림` : "";
  const body = lead(chosen.content);
  const bits = [idText(chosen) === String(openId || "") ? "지금 연 글" : "", when, body ? `본문 「${body}」` : ""].filter(Boolean);
  tails.set(chosen, `(${bits.join(" · ")}, 같은 제목 ${same.length + 1}개 중)`);
};

/** 표시해 둔 꼬리. 같은 제목 글이 없으면 빈 글자. */
export const twinTail = (post) => (post && typeof post === "object" ? tails.get(post) || "" : "");
