/**
 * 사용자 말의 따옴표 글이 가리키는 대상 이름인가, 새 이름·값인가(#1757 51R, tools/lib/targets.js otherQuotedName).
 * 「'봄 신청서 2'로 바꿔 줘」의 따옴표 글은 바꿀 값이라, 고른 대상과 이름이 달라도 다른 대상을 짚은 것이 아니다.
 */

/** 따옴표 바로 뒤가 「(으)로·라는·라고」이면 새 이름·값으로 준 따옴표 글이다. */
export const newValueQuote = (said, quoted) => {
  const text = String(said || "");
  const at = text.indexOf(quoted);
  if (at < 0) return false;
  const after = text.slice(at + quoted.length).replace(/^\s*['"’”」』]/, "");
  return /^\s*(으로|로|이라는|라는|이라고|라고)/.test(after);
};
