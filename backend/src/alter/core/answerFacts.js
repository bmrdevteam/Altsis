/**
 * 답이 꼭 전해야 할 사실(합계·기준·건수)을 지키는 계약. No domain imports.
 *
 * 저가 모델은 같은 도구 결과를 받고도 실행마다 합계 행, 기준 문장, 건수를 넣었다 뺐다 한다
 * (2026-12-11 7차 측정: 학년별 인원의 합계 159명과 기준 학기, 채점 대기 건수, 남은 입력 수가 6차에는 있고 7차에는 빠짐).
 * 도구는 확정된 사실을 answerFacts로 함께 내고, 답이 그 숫자를 빠뜨렸으면 코드가 답 끝에 한 줄로 붙인다.
 * 숫자가 들어 있는 사실만 본다. 숫자 없는 말은 답이 다른 말로 옮겨도 맞는지 코드가 가릴 수 없다.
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

/** 답이 이 숫자(와 단위)를 말했는가. 숫자 앞뒤가 다른 숫자로 이어지면 같은 숫자가 아니다. */
const mentions = (answer, { number, unit }) => {
  const text = plainNumber(answer);
  const re = new RegExp(`(?<![\\d.])${number.replace(".", "\\.")}(?![\\d])\\s*${unit ? `(?:${unit})` : ""}`);
  return re.test(text);
};

/** 답이 빠뜨린 사실 줄. 숫자가 없는 사실은 보지 않는다. */
export const missingFacts = (answer, facts = []) => {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(facts) ? facts : []) {
    const line = String(raw || "").replace(/\s+/g, " ").trim().slice(0, MAX_LINE);
    if (!line || seen.has(line)) continue;
    seen.add(line);
    const tokens = factTokens(line);
    if (!tokens.length) continue;
    if (tokens.every((token) => mentions(answer, token))) continue;
    out.push(line);
  }
  return out.slice(0, MAX_FACTS);
};

/**
 * 빠진 사실을 답 끝에 붙인다. 답이 비었거나 빠진 것이 없으면 그대로.
 * @param {string} answer
 * @param {string[]} facts
 */
export const keepAnswerFacts = (answer, facts = []) => {
  const text = String(answer || "").trim();
  if (!text) return text;
  const missing = missingFacts(text, facts);
  if (!missing.length) return text;
  const block = missing.length === 1 ? missing[0] : missing.map((line) => `- ${line}`).join("\n");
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
