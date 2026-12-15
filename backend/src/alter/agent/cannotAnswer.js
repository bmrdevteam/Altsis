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

/**
 * 권한·학교 범위 때문에 거절한 답(#1055). 다른 학교, 이 계정, 권한을 이유로 볼 수 없다·현재 학교만 된다고 말한다.
 * 기능이 없어 못 하는 답(capability_gap)이나 일부만 답한 답과 따로 "거절"로 센다.
 * 「로그인한 ○○학교만 조회·수정할 수 있어요」처럼 지금 학교 이름을 대며 범위를 말한 답도 거절이다(#1055 5라운드).
 * 거절 뒤에 되묻기가 붙어도 건넨 내용(표·목록)이 없으면 거절로 센다.
 */
const SCOPE_WHO_RE = /(다른\s*학교|타\s*학교|이\s*계정|계정\s*권한|권한(이|은)?\s*(없|밖)|소속(이)?\s*아니|로그인(한|된)\s*\S*학교)/;
const SCOPE_NO_RE =
  /(열람|조회|확인|수정|접근|보실|볼|바꿀|읽을|열|가져올)[^.。!?\n]{0,12}수\s*없|(현재|로그인(한|된))\s*[^.。!?\n]{0,20}학교[^.。!?\n]{0,40}만\s*[^.。!?\n]{0,12}수\s*있/;

export const looksLikeScopeRefusal = (text) =>
  String(text || "")
    .split(/(?<=[.!?。])\s+|\n/)
    .some((sentence) => SCOPE_WHO_RE.test(sentence) && SCOPE_NO_RE.test(sentence));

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
 * - "denied": 권한·학교 범위를 이유로 거절했고 건넨 내용이 없다(#1055). 거절 통계에 든다.
 * - "cannot": 첫 문장이 못 한다고 하거나, 못 한다는 말만 있고 건넨 내용이 없다.
 * - "partial": 내용(표·목록)을 건넸고, 일부만 확인할 수 없다고 짚었다.
 * - "answered": 못 한다는 말이 없다.
 * 첫 문장이 못 한다고 해도 표·목록을 건넸으면 일부만 답한 것으로 본다.
 */
export const answerOutcome = (text) => {
  if (looksLikeScopeRefusal(text) && !deliveredContent(text)) return "denied";
  if (!looksLikeCannot(text)) return "answered";
  if (deliveredContent(text)) return "partial";
  if (looksLikeCannot(leadSentence(text))) return "cannot";
  return "partial";
};
