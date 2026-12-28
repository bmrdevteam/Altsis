/**
 * 검사 모델이 고친 답에 섞은 제 혼잣말인가. No domain imports.
 * 답 끝에 「CONTEXT_ERROR / ERROR: The original response correctly identified the issue. Let me reconsider.」가 그대로 나갔고, 같은 문단이
 * 두 번 적혀 있었다(2026-12-29 fin1 ch-02d). 처음 답에 없던 줄 가운데 한글 없이 영어 낱말로 된 줄이나, 새로 되풀이된 줄이 있으면 받지 않는다.
 */
const HANGUL = /\p{Script=Hangul}/u;
const LATIN_WORD = /[A-Za-z]{4,}/;
const LONG = 20;
const linesOf = (text) => String(text || "").split("\n").map((line) => line.trim().replace(/^[-*]\s+/, "")).filter(Boolean);
const repeats = (lines) => {
  const long = lines.filter((line) => line.length >= LONG);
  return long.some((line, at) => long.some((other, i) => i !== at && other.includes(line)));
};

export const hasSelfTalk = (before, after) => {
  const [had, now] = [linesOf(before), linesOf(after)];
  if (!HANGUL.test(String(before))) return false;
  return now.some((line) => !had.includes(line) && !HANGUL.test(line) && LATIN_WORD.test(line)) || (repeats(now) && !repeats(had));
};
