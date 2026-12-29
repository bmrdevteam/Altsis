/**
 * 앞 답이나 앞 카드에 없던 잘못을 있었다고 하는 문장을 뺀다.
 *
 * 카드의 한글 금액이 처음부터 맞았는데 「앞 카드에는 「일」이 빠진 「금이백십일만오천원」으로 되어 있어서 바로잡았습니다」라고
 * 했고, 새 대화에서도 되풀이됐다(2026-12-28 #2847 40묶음). 옮겨 적었다는 말이 앞 대화와 카드 어디에도 없을 때만 뺀다.
 * 모델이 제 답을 고쳐 쓰며 남긴 「Here is the corrected answer:」도 그 앞의 초안과 함께 뺀다.
 */
const EARLIER = ["앞 카드", "앞서 만든 카드", "이전 카드", "앞 문서", "이전 문서", "앞 답", "이전 답"];
const SLIP = ["바로잡", "잘못", "틀리", "틀린", "되어 있", "들어가 있", "적혀 있"];
const QUOTED = /[「"“]([^「」"“”]{4,40})[」"”]/gu;
const SAID = "다고 ";
const QUOTE_SAID = "다라고 ";
const DID_SAY = "고 한";
const HAD_SAID = "고 했";
const THEN = "그때는 ";
const BEFORE = "앞서";
const BUT = "지만 ";
const NOT = "않";
const WAS_NONE = "없었";
/** 「앞서 "고쳤습니다"라고 말씀드렸지만 실제로는 고치지 않은 상태」(2026-12-29 ch-07c·09c), 「만들어졌다고 말씀드렸지만 실제로는 카드가 없었습니다」(ch-18d). */
const confesses = (sentence) => sentence.includes(BEFORE) && sentence.includes(BUT) && (sentence.includes(NOT) || sentence.includes(WAS_NONE)) && Boolean(claimed(sentence));
/** 「줄였다고 했던 내용은」에서 앞에 했다는 말의 줄기(「줄였」). */
const claimed = (sentence) => {
  const plain = sentence.replace(/["“”「」]/g, "");
  const at = Math.max(plain.indexOf(SAID), plain.indexOf(QUOTE_SAID));
  return at > 1 ? plain.slice(0, at).split(/\s/).pop() : "";
};
const squash = (text) => String(text || "").replace(/[\s*_`,]/g, "");

const invents = (sentence, seen) => {
  if (!confesses(sentence) && !(EARLIER.some((word) => sentence.includes(word)) && (sentence.includes(DID_SAY) || sentence.includes(HAD_SAID) || SLIP.some((word) => sentence.includes(word))))) return false;
  const quotes = [...sentence.matchAll(QUOTED)].map((m) => squash(m[1]));
  if (quotes.length) return !quotes.some((one) => seen.includes(one));
  const stem = claimed(sentence);
  return stem.length > 1 && !seen.includes(stem);
};

/** seen: 앞 대화와 이번 말, 떠 있던 카드의 글 */
export const withoutInventedSlip = (text, seen) => {
  const raw = String(text || "");
  const known = squash(seen);
  let cut = false;
  const kept = raw
    .split("\n")
    .map((line) => {
      const parts = line.split(/(?<=[.!?。])\s+/);
      const rest = parts.filter((one) => !invents(one, known));
      if (rest.length === parts.length) return line;
      cut = true;
      const joined = rest.join(" ");
      return joined.startsWith(THEN) ? joined.replace(/^[^,.]*, /, "") : joined; // 뺀 고백에 딸린 앞마디
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cut && kept ? kept : raw;
};

/** 모델이 스스로 한 점검을 영어로 남긴 줄(「Hidden line check: none needed.」, 2026-12-29 ch-09a). */
const OWN_CHECK = /^[ -~]*\bcheck: none\b[ -~]*$\n*/gim;
const RETAKE = /^[^\n]*\bcorrected (?:answer|version|response)\b[^\n]*:\s*$/im;
const HANGUL = /\p{Script=Hangul}/u;
/** 한국어 답 가운데 끼인 영어 자기 정정. 그 뒤에 다시 쓴 답만 남긴다. */
export const withoutRetake = (text) => {
  const raw = String(text || "").replace(OWN_CHECK, "").trim() || String(text || "");
  const found = RETAKE.exec(raw);
  if (!found || HANGUL.test(found[0])) return raw;
  const after = raw.slice(found.index + found[0].length).trim();
  return HANGUL.test(after) ? after : raw;
};
