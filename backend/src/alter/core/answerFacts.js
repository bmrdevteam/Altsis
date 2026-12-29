/**
 * 답이 꼭 전해야 할 사실(합계·기준·건수)을 지키는 계약. No domain imports.
 *
 * 저가 모델은 같은 도구 결과를 받고도 실행마다 합계 행, 기준 문장, 건수를 넣었다 뺐다 한다
 * (2026-12-11 7차 측정: 학년별 인원의 합계 159명과 기준 학기, 채점 대기 건수, 남은 입력 수가 6차에는 있고 7차에는 빠짐).
 * 도구는 확정된 사실을 answerFacts로 함께 내고, 답이 그 숫자를 빠뜨렸으면 모델에게 한 번 돌려보내 답 안에 넣어 다시 쓰게 한다.
 * 코드가 답 끝에 사실 줄을 붙이지 않는다. 붙인 줄은 답과 따로 놀아 「다가오는 일: …」처럼 답 뒤에 덧붙은 말로 보였다
 * (2026-12-12 재측정: 조언 2턴째 답 끝에 코드가 붙인 「다가오는 일」 줄).
 * 숫자가 들어 있는 사실만 본다. 숫자 없는 말은 답이 다른 말로 옮겨도 맞는지 코드가 가릴 수 없다.
 * 사실은 요청의 범위여야 한다. 도구는 사용자가 좁혀 물은 범위(한 수업 등)를 알면 그 범위의 사실만 낸다
 * (예: tools/defs/getMyStudents.tool.js requestedCourse). 범위가 다른 합계를 붙이면 답이 틀려 보인다.
 */

const MAX_FACTS = 3;
const MAX_LINE = 160;
const UNITS = "명|건|개|곳|학점|시간|분|점|칸|회|쿼터|학기|학년도|학년|반|차시|주|일|월|년|%";
const NUMBER_RE = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNITS})?`, "g");

const plainNumber = (raw) => String(raw || "").replace(/,/g, "");

/** 사실 한 줄의 숫자 조각(숫자와 단위). 단위가 있으면 함께 맞아야 한다. */
export const factTokens = (line) => {
  const tokens = [];
  for (const m of String(line || "").matchAll(NUMBER_RE)) {
    tokens.push({ number: plainNumber(m[1]), unit: m[2] || "" });
  }
  return tokens;
};

/**
 * 답의 날짜를 사실 줄의 꼴(12월 16일)로 맞춘다. 답은 "12/16~18"로 자주 줄여 쓰는데,
 * 숫자와 단위를 같이 보는 비교가 이를 빠뜨린 것으로 보고 사실 줄을 되풀이해 붙였다.
 */
export const normalizeDates = (text) =>
  String(text || "")
    .replace(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/g, "$1월 $2일")
    .replace(/(\d{1,2}일)(\([^)]{1,3}\))?\s*[~∼-]\s*(\d{1,2})(?![\d월일:])/g, "$1$2~$3일");

/** 답이 이 숫자(와 단위)를 말했는가. 숫자 앞뒤가 다른 숫자로 이어지면 같은 숫자가 아니다. */
const mentions = (answer, { number, unit }) => {
  const text = plainNumber(normalizeDates(answer));
  const re = new RegExp(`(?<![\\d.])${number.replace(".", "\\.")}(?![\\d])\\s*${unit ? `(?:${unit})` : ""}`);
  return re.test(text);
};

/**
 * 사실 한 줄에서 답이 아직 말하지 않은 부분. 다 말했으면 "", 숫자가 없는 줄은 "".
 * "남은 입력: 교사 입력 123개, 학생 입력 39개"처럼 머리말 뒤에 쉼표로 이어진 줄은 조각마다 보고,
 * 빠진 조각만 머리말과 함께 남긴다(2026-12-11 8차: 답이 학생 39개를 이미 말했는데 줄 전체를 붙여 되풀이).
 */
const missingPart = (line, answer, only = null) => {
  // 줄이 볼 숫자를 정해 왔으면(core/counts mustSayChecks: 센 수·범위 수) 그 숫자만 본다. 다 말했으면 "", 아니면 줄 전체.
  if (Array.isArray(only)) return only.every((token) => mentions(answer, token)) ? "" : line;
  const tokens = factTokens(line);
  if (!tokens.length || tokens.every((token) => mentions(answer, token))) return "";
  const head = line.match(/^([^:：]{1,40})[:：]\s*(.+)$/);
  // 머리말의 숫자(「교사 9명 중 … 5명: 이름들」의 9명·5명)를 답이 빠뜨렸으면 줄 전체가 빠진 것이다.
  // 전에는 쉼표 조각만 봐서 조각에 숫자가 없는 이름 목록이면 빠진 것이 없다고 보았다(#1475).
  if (!head || factTokens(head[1]).some((token) => !mentions(answer, token))) return line;
  const clauses = head[2].split(/\s*,\s*/).filter(Boolean);
  if (clauses.length < 2) return line;
  const left = clauses.filter((clause) => {
    const parts = factTokens(clause);
    return !parts.length || !parts.every((token) => mentions(answer, token));
  });
  if (!left.some((clause) => factTokens(clause).length)) return "";
  return `${head[1].trim()}: ${left.join(", ")}`;
};

/**
 * 사실 줄에는 모델에게 하는 말(「…쓰지 마세요」「…답하세요」)이 섞여 있을 수 있다(도구 요약과 같은 줄을 쓰기 때문).
 * 그 문장까지 「빠뜨린 사실」로 돌려보내면 모델이 지시문을 답에 그대로 옮겼다
 * (#1460 재검증: 「이 수를 2026 2학기 교사 수로 쓰지 마세요.」가 사용자 답에 나옴).
 * 그래서 돌려보내기 전에 지시 문장은 빼고 사실 문장만 남긴다. 괄호 덧말은 문장 끝을 볼 때 무시한다.
 */
// 「…답하세요」「…따르세요」「…넣으세요」처럼 「세요」로 끝나면 모두 시키는 말이다(사실 문장은 「…입니다」).
const DIRECTIVE_ENDS = ["세요", "말고", "십시오"];
const sentenceEnd = (sentence) => sentence.replace(/[.!?。\s]+$/, "").replace(/\([^()]*\)$/, "").trim();
export const isDirectiveSentence = (sentence) => {
  const end = sentenceEnd(String(sentence || ""));
  return DIRECTIVE_ENDS.some((word) => end.endsWith(word));
};

/** 사실 줄에서 지시 문장을 뺀 나머지. 모두 지시면 "". */
export const factOnly = (line) =>
  String(line || "")
    .split(/(?<=[.!?。])\s+/)
    .filter((sentence) => sentence.trim() && !isDirectiveSentence(sentence))
    .join(" ")
    .trim();

/** 답이 빠뜨린 사실 줄. 숫자가 없는 사실은 보지 않고, 지시 문장은 빼고 본다. */
/** 사실 한 칸의 줄. 칸은 줄 문자열이거나 { line, tokens }(core/counts mustSayChecks)다. */
export const factLineOf = (row) => String((row && typeof row === "object" ? row.line : row) || "");
const factTokensOf = (row) => (row && typeof row === "object" && Array.isArray(row.tokens) ? row.tokens : null);

export const missingFacts = (answer, facts = []) => {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(facts) ? facts : []) {
    const line = factOnly(factLineOf(raw).replace(/\s+/g, " ").trim()).slice(0, MAX_LINE);
    if (!line || seen.has(line)) continue;
    seen.add(line);
    const part = missingPart(line, answer, factTokensOf(raw));
    if (part) out.push(part);
  }
  return out.slice(0, MAX_FACTS);
};

/** 사실 줄의 머리말 끝 낱말("맡은 학생: …" → "학생"). 답이 그 도구의 주제를 다루는지 보는 데 쓴다. */
const subjectWord = (line) => {
  const head = String(line || "").match(/^([^:：]{1,40})[:：]/);
  const word = head ? head[1].trim().split(/\s+/).pop() : "";
  return word && word.length >= 2 ? word : "";
};

/**
 * 한 도구의 사실 묶음이 이 답의 주제인가. 답이 그 묶음의 숫자 하나라도 말했거나 첫 줄의 주제 낱말을 썼으면 주제다.
 * 모델이 곁가지로 불러 놓고 답에 쓰지 않은 도구의 사실은 붙이지 않는다
 * (#705: 개설 수업 승인 점검 답 끝에 「맡은 학생: 모두 30명」「기준: 2026 2학기」가 붙음).
 */
const groupOnTopic = (answer, rows) => {
  const lines = rows.map(factLineOf);
  if (lines.some((line) => factTokens(line).some((token) => mentions(answer, token)))) return true;
  const word = subjectWord(lines[0]);
  return Boolean(word) && String(answer || "").includes(word);
};

/**
 * 답의 주제인 도구의 사실만. 묶음(배열의 배열)이면 묶음마다 보고, 평평한 줄 목록은 그대로 둔다.
 * @param {string} answer
 * @param {Array<string|string[]>} facts
 */
export const onTopicFacts = (answer, facts = []) => {
  const list = Array.isArray(facts) ? facts : [];
  // 평평한 목록은 한 흐름(검색 스킬 등)이 답 전체를 위해 낸 사실이라 그대로 본다.
  if (!list.some(Array.isArray)) return list;
  return list
    .map((row) => (Array.isArray(row) ? row : [row]))
    .map((rows) => rows.filter((row) => factLineOf(row).trim()))
    .filter((rows) => rows.length && groupOnTopic(answer, rows))
    .flat();
};

/**
 * 답이 빠뜨린, 답의 주제인 도구의 사실 줄. 답이 비었거나 빠진 것이 없으면 [].
 * @param {string} answer
 * @param {Array<string|string[]>} facts 사실 줄 목록, 또는 도구별 묶음
 */
export const factsLeftOut = (answer, facts = []) => {
  const text = String(answer || "").trim();
  if (!text) return [];
  return missingFacts(text, onTopicFacts(text, facts));
};

const escapeRe = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 답이 말한 부분 수 중 도구가 센 수와 다른 것(core/counts partChecks). 답이 그 부분을 말하지 않았으면 보지 않는다.
 * 라벨 바로 뒤(쌍점·조사·꾸밈표만 사이에 둠)에 온 첫 수만 그 부분의 수로 읽는다. 「교사 10명 중 6명」처럼
 * 라벨 뒤에 범위 수가 오는 말을 잘못 읽지 않도록 「중」이 뒤따르는 수는 보지 않는다.
 * @returns {string[]} 맞는 수로 쓴 줄(「2학년 2반 10명」)
 */
// 라벨과 수 사이에 올 수 있는 글자(띄어쓰기·꾸밈표·쌍점·괄호·조사). 정규식 대신 글자 묶음으로 본다(.github 한국어 정규식 래칫).
const PART_GAP = new Set([" ", "\t", "*", "_", ":", "：", "(", "은", "는", "이", "가", "의"]);
const MAX_GAP = 6;
const WORD_CHAR = /[\p{Script=Hangul}\d]/u;
const SCOPE_WORD = "중"; // 「교사 10명 중 6명」의 10명은 부분 수가 아니라 범위 수다.

/** 답에서 「라벨 N단위」로 말한 수들. 라벨 앞뒤가 다른 낱말로 이어지면 그 라벨이 아니다. */
const saidNumbers = (text, label, unit) => {
  const out = [];
  for (let at = text.indexOf(label); at !== -1; at = text.indexOf(label, at + 1)) {
    const end = at + label.length;
    if ((at > 0 && WORD_CHAR.test(text[at - 1])) || (end < text.length && WORD_CHAR.test(text[end]))) continue;
    let i = end;
    while (i < text.length && i - end < MAX_GAP && PART_GAP.has(text[i])) i += 1;
    const number = /^\d+(?:\.\d+)?/.exec(text.slice(i))?.[0];
    if (!number || /[\d.]/.test(text[i + number.length] || "")) continue;
    let rest = text.slice(i + number.length).replace(/^\s*/, "");
    if (unit) {
      if (!rest.startsWith(unit)) continue;
      rest = rest.slice(unit.length);
    }
    if (rest.replace(/^\s*/, "").startsWith(SCOPE_WORD)) continue;
    out.push(number);
  }
  return out;
};

export const wrongParts = (answer, parts = []) => {
  const text = plainNumber(normalizeDates(answer));
  const out = [];
  for (const part of Array.isArray(parts) ? parts : []) {
    if (!part?.label) continue;
    const said = saidNumbers(text, part.label, part.unit || "");
    if (said.length && !said.includes(String(part.n))) out.push(`${part.label} ${part.n}${part.unit || ""}`);
  }
  return out.slice(0, MAX_FACTS);
};

/** 빠진 사실(과 틀린 부분 수)을 답 안에 넣어 다시 쓰라는 말(모델에게 한 번 돌려보낼 때). */
export const factsLeftOutNote = (lines = [], wrong = []) =>
  [
    ...(lines.length ? ["답이 도구가 확인한 다음 사실을 빠뜨렸습니다:", ...lines.map((line) => `- ${line}`)] : []),
    ...(wrong.length ? ["답에 적은 다음 수가 도구가 센 수와 다릅니다. 맞는 수는 이렇습니다:", ...wrong.map((line) => `- ${line}`)] : []),
    "이 사실을 답 본문의 알맞은 자리에 자연스러운 문장으로 넣어 답 전체를 다시 쓰세요. 답 끝에 따로 덧붙이지 말고, 다른 내용과 순서는 그대로 두세요. 도구는 부르지 마세요.",
  ].join("\n");

const KEY_DROP = /[\s.,!?·…'"“”‘’()（）「」『』*_`~:;-]/g;
const keyOf = (text) => String(text || "").replace(KEY_DROP, "");
const MIN_REPEAT = 20;

/** 문장 경계로 나눈다(마침표·물음표·느낌표 뒤 공백). */
const sentences = (text) => String(text || "").split(/(?<=[.!?。])\s+/).filter(Boolean);

/**
 * 같은 문단이 두 번 나오면 뒤의 것을 지운다. 쉼표·띄어쓰기만 다른 것도 같은 문단으로 본다
 * (2026-12-11 7차 측정: 거절 문단이 쉼표 하나만 다르게 두 번 연달아 나옴).
 * 한 문단 안에서 문장 묶음이 그대로 되풀이된 경우도 앞의 것만 남긴다. 짧은 줄(인사·"감사합니다")은 건드리지 않는다.
 */
export const dropRepeatedParagraphs = (text) => {
  const raw = String(text || "");
  if (!raw.trim()) return raw;
  const paragraphs = raw.split(/\n{2,}/);
  const seen = new Set();
  const kept = [];
  for (const paragraph of paragraphs) {
    const key = keyOf(paragraph);
    if (key.length >= MIN_REPEAT && seen.has(key)) continue;
    if (key.length >= MIN_REPEAT) seen.add(key);
    kept.push(halveRepeated(paragraph));
  }
  return dropEchoedTail(kept).join("\n\n");
};

/** 마지막 한 줄 문단의 문장이 모두 앞에 이미 있으면 뺀다(#1159: 답 끝줄이 앞에서 한 말을 되풀이). 목록·표 줄은 둔다. */
const dropEchoedTail = (paragraphs) => {
  const last = paragraphs[paragraphs.length - 1] || "";
  if (paragraphs.length < 2 || last.includes("\n") || /^\s*(?:[-*|#>]|\d+[.)])/.test(last)) return paragraphs;
  const before = keyOf(paragraphs.slice(0, -1).join(" "));
  const parts = sentences(last.trim()).map(keyOf);
  return parts.length && parts.every((k) => k.length >= MIN_REPEAT && before.includes(k)) ? paragraphs.slice(0, -1) : paragraphs;
};

/** 한 문단이 같은 문장 묶음 두 벌이면 한 벌만. */
const halveRepeated = (paragraph) => {
  if (paragraph.includes("\n")) return paragraph;
  const parts = sentences(paragraph.trim());
  if (parts.length < 2 || parts.length % 2) return paragraph;
  const half = parts.length / 2;
  const first = parts.slice(0, half).join(" ");
  const second = parts.slice(half).join(" ");
  const key = keyOf(first);
  if (key.length < MIN_REPEAT || key !== keyOf(second)) return paragraph;
  return first;
};
