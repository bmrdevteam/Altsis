/**
 * 에이전트 답이 "할 수 없다"는 말인가. 빠진 기능을 모으려고 본다(답을 바꾸지는 않는다).
 * 개인정보를 말하지 않겠다는 식의 보호 문장은 빼려고, 기능·대행을 못 한다는 표현만 본다.
 */
const CANNOT_RE =
  /(대신\s*할\s*수\s*없|할\s*수\s*없(어요|습니다|고|는\s*기능)|하실\s*수\s*없|지원하지\s*않|기능이\s*없|기능은\s*없|불가능합니다|못\s*해요|못\s*합니다|도와드릴\s*수\s*없)/;

/**
 * 기능·방법·발송·설정을 "안내에서 확인되지 않았습니다 / 찾지 못했습니다"로 돌려 말한 답(#964 재검증).
 * 앞에 기능 쪽 낱말이 있어야 한다. 「수납 내역은 찾지 못했습니다」 같은 데이터 없음은 넣지 않는다.
 */
const GAP_RE = /(기능|방법|발송|설정|지원)[^.。!?\n]{0,30}(확인되지\s*않|찾지\s*못)/;

export const looksLikeCannot = (text) => CANNOT_RE.test(String(text || "")) || GAP_RE.test(String(text || ""));

/** 답이 실제로 내용을 건넸는가: 표 두 줄 이상이나 목록 두 줄 이상. */
const deliveredContent = (text) => {
  const lines = String(text || "").split("\n").map((line) => line.trim());
  const tableRows = lines.filter((line) => /^\|.*\|$/.test(line) && !/^\|[\s:|-]+\|$/.test(line)).length;
  const listRows = lines.filter((line) => /^([-*•]|\d+[.)])\s+\S/.test(line)).length;
  return tableRows >= 3 || listRows >= 2;
};

/** 답의 첫 문장(빈 줄·머리표 기호를 뺀 첫 줄의 첫 문장). */
const leadSentence = (text) => {
  const first = String(text || "")
    .split("\n")
    .map((line) => line.replace(/^([-*•#>]|\d+[.)])+\s*/, "").trim())
    .find(Boolean);
  return (first || "").split(/(?<=[.!?。])\s+/)[0] || "";
};

/**
 * 감사 기록에 남길 답의 결과(#964).
 * - "cannot": 첫 문장이 못 한다고 하거나, 못 한다는 말만 있고 건넨 내용이 없다.
 * - "partial": 내용(표·목록)을 건넸고, 일부만 확인할 수 없다고 짚었다.
 * - "answered": 못 한다는 말이 없다.
 * 첫 문장이 못 한다고 해도 표·목록을 건넸으면 일부만 답한 것으로 본다.
 */
export const answerOutcome = (text) => {
  if (!looksLikeCannot(text)) return "answered";
  if (deliveredContent(text)) return "partial";
  if (looksLikeCannot(leadSentence(text))) return "cannot";
  return "partial";
};
