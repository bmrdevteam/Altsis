/**
 * 저장했다고 읽히는 한 문장 때문에 되돌린 답이 본문을 잃었는가(2026-12-26 teacher tc-record-oneline).
 *
 * 세특 문장을 써 놓고 「메모에 있던 내용만 넣었습니다」라고 덧붙인 답을 저장 이야기로 보고 되돌렸더니, 모델이 세특은 빼고
 * 「저장하지 않았습니다. 위 문장은 …」만 남겼다. 사용자는 위 문장을 본 적이 없다. 본문이 사라졌으면 처음 답을 쓰고,
 * 걸린 문장은 상태 점검(agent/outcomeCheck.js)이 그 문장만 고친다.
 */
const MIN_BODY = 120;
const KEEP_SHARE = 0.4;
const wordsOf = (text) => [...new Set(String(text || "").split(/[\s\p{P}\p{S}]+/u).filter((word) => word.length >= 2))];

/** claims: 처음 답에서 걸린 문장들(본문으로 세지 않는다). */
export const keepBody = (before, after, claims = []) => {
  const body = claims.reduce((text, claim) => text.replace(claim, ""), String(before || "")).trim();
  if (body.length < MIN_BODY) return after;
  const words = wordsOf(body);
  const reply = String(after || "");
  const kept = words.filter((word) => reply.includes(word)).length;
  return kept < words.length * KEEP_SHARE ? before : after;
};
