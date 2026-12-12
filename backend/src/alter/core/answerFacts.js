/**
 * 답이 꼭 전해야 할 사실(합계·기준·건수)을 지키는 계약. No domain imports.
 *
 * 저가 모델은 같은 도구 결과를 받고도 실행마다 합계 행, 기준 문장, 건수를 넣었다 뺐다 한다
 * (2026-12-11 7차 측정: 학년별 인원의 합계 159명과 기준 학기, 채점 대기 건수, 남은 입력 수가 6차에는 있고 7차에는 빠짐).
 * 도구는 확정된 사실을 answerFacts로 함께 내고, 답이 그 숫자를 빠뜨렸으면 코드가 답 끝에 한 줄로 붙인다.
 * 숫자가 들어 있는 사실만 본다. 숫자 없는 말은 답이 다른 말로 옮겨도 맞는지 코드가 가릴 수 없다.
 * 사실은 요청의 범위여야 한다. 도구는 사용자가 좁혀 물은 범위(한 수업 등)를 알면 그 범위의 사실만 낸다
 * (예: tools/defs/getMyStudents.tool.js requestedCourse). 범위가 다른 합계를 붙이면 답이 틀려 보인다.
 */

const MAX_FACTS = 3;
const MAX_LINE = 160;
const UNITS = "명|건|개|학점|시간|분|점|칸|회|쿼터|학기|학년도|학년|반|차시|주|일|월|년|%";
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
const missingPart = (line, answer) => {
  const tokens = factTokens(line);
  if (!tokens.length || tokens.every((token) => mentions(answer, token))) return "";
  const head = line.match(/^([^:：]{1,40})[:：]\s*(.+)$/);
  if (!head) return line;
  const clauses = head[2].split(/\s*,\s*/).filter(Boolean);
  if (clauses.length < 2) return line;
  const left = clauses.filter((clause) => {
    const parts = factTokens(clause);
    return !parts.length || !parts.every((token) => mentions(answer, token));
  });
  if (!left.some((clause) => factTokens(clause).length)) return "";
  return `${head[1].trim()}: ${left.join(", ")}`;
};

/** 답이 빠뜨린 사실 줄. 숫자가 없는 사실은 보지 않는다. */
export const missingFacts = (answer, facts = []) => {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(facts) ? facts : []) {
    const line = String(raw || "").replace(/\s+/g, " ").trim().slice(0, MAX_LINE);
    if (!line || seen.has(line)) continue;
    seen.add(line);
    const part = missingPart(line, answer);
    if (part) out.push(part);
  }
  return out.slice(0, MAX_FACTS);
};

// 답 끝의 되묻는 문단("…할까요?"). 사실은 본문에 속하므로 이 문단 앞에 넣는다
// (2026-12-11 8차: 남은 입력 줄이 마지막 질문 뒤에 붙어 질문이 본문 중간에 낀 것처럼 읽힘).
const QUESTION_END = /[?？]\s*$/;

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
const groupOnTopic = (answer, lines) => {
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
    .map((rows) => rows.map((row) => String(row || "").trim()).filter(Boolean))
    .filter((rows) => rows.length && groupOnTopic(answer, rows))
    .flat();
};

/**
 * 빠진 사실을 답 본문 끝(마지막 되묻는 문단 앞)에 붙인다. 답이 비었거나 빠진 것이 없으면 그대로.
 * 답이 다루지 않은 도구의 사실은 붙이지 않는다(onTopicFacts).
 * @param {string} answer
 * @param {Array<string|string[]>} facts 사실 줄 목록, 또는 도구별 묶음
 */
export const keepAnswerFacts = (answer, facts = []) => {
  const text = String(answer || "").trim();
  if (!text) return text;
  const missing = missingFacts(text, onTopicFacts(text, facts));
  if (!missing.length) return text;
  const block = missing.length === 1 ? missing[0] : missing.map((line) => `- ${line}`).join("\n");
  const paragraphs = text.split(/\n{2,}/);
  const last = paragraphs[paragraphs.length - 1];
  if (paragraphs.length > 1 && QUESTION_END.test(last) && !last.includes("\n")) {
    return [...paragraphs.slice(0, -1), block, last].join("\n\n");
  }
  return `${text}\n\n${block}`;
};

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
  return kept.join("\n\n");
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
