/**
 * 답이 지켜야 할 수와 값(계획 4단계: 수는 한 곳에서 대조). No domain imports.
 *
 * 전에는 도구마다 answerFacts 문자열을 따로 지었다(도구 17곳). 세는 기준도 문장도 도구마다 달라
 * 제출 인원·정원·학생 수·수업 수가 엇갈린 이슈가 계속 나왔다(#1402 #1475 #1483 #1488 #1507),
 * 학교 전체 수업 7개를 받은 답이 그중 3개를 「담당하신 수업」이라 부르기도 했다(2026-12-16 기준선 4회차 ct-my-courses-total).
 * 이제 도구는 이 모듈의 모양 하나로만 낸다(결과의 mustSay 칸):
 *  - count: 무엇을(what), 어떤 기준으로(basis), 몇 개(n, unit). 부분(parts)이 있으면 합은 코드가 부분에서 센다.
 *    부분의 합이 전체와 다를 수밖에 없으면(한 학생이 두 수업에 있음 등) 그 까닭(overlap)을 함께 적는다.
 *    무엇 중 몇 개인지(of)를 적어 범위를 숫자로 남긴다(「학교 전체 수업 7개 중 이 계정의 수업 0개」).
 *  - value: 숫자가 아닌 확정 값(기준 학기, 주소, 날짜 범위).
 * 답 확인(core/answerFacts)은 이 모양을 줄로 바꾼 것만 본다. 도구 결과의 다른 칸은 보지 않는다.
 *
 * 답이 꼭 말할 것(requiredLine)은 머리 수(n과 범위 of)뿐이다. 부분(parts)은 답이 그 부분을 말했을 때 수가 맞는지만 본다(partChecks).
 * 처음(4단계 첫 판)에는 부분까지 모두 꼭 말하게 해, 묻지 않은 등급별 인원(아카데미 관리자 1명·학교 관리자 4명…)을 빠뜨렸다며
 * 답을 한 번 더 쓰게 했다(2026-12-16 기준선 6회차: ct-teachers-no-zero 2.96 → 4.5 Alt). 묻는 말이 부분 자체이면(남은 입력 교사·학생)
 * partsOnly로 부분이 머리 수다.
 */

import { factTokens } from "./answerFacts.js";

const MAX_PARTS = 12;
const MAX_NAMES = 12;

const text = (value, max = 120) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const whole = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : NaN);
const sumOf = (parts) => parts.reduce((sum, part) => sum + part.n, 0);

/**
 * 센 수 하나. n을 주지 않고 parts를 주면 n은 부분의 합이다.
 * @param {{ what: string, n?: number, unit?: string, basis?: string, parts?: Array<{ label: string, n: number, unit?: string }>,
 *   of?: { what: string, n: number } | null, overlap?: string, names?: string[], more?: boolean, partsOnly?: boolean }} spec
 * partsOnly: 답이 지킬 것은 부분뿐이고 합은 말하지 않아도 되는 수(예: 남은 입력 교사·학생). 합은 n에 남는다.
 * optional: 꼭 말하지 않아도 되지만 「라벨 N명」으로 말하면 맞아야 하는 수의 라벨(예: 이름 조건에서 빠진 「나머지」).
 * basisRequired: 기준(basis)의 숫자도 답이 말해야 한다(지금 학기가 아닌 학기를 읽었을 때).
 */
const cleanList = (parts) =>
  (Array.isArray(parts) ? parts : [])
    .map((part) => ({ label: text(part?.label, 40), n: whole(part?.n), ...(part?.unit ? { unit: text(part.unit, 6) } : {}) }))
    .filter((part) => part.label && Number.isFinite(part.n))
    .slice(0, MAX_PARTS);

export const count = ({ what, n, unit = "명", basis = "", parts = [], of = null, overlap = "", names = [], more = false, partsOnly = false, breakdowns = [], optional = "", basisRequired = false }) => {
  const cleanParts = cleanList(parts);
  // 부분이 하나뿐이고 전체와 같으면 나눈 것이 없다(「학생 40명: 구성원 40명」). 싣지 않는다.
  if (!partsOnly && cleanParts.length === 1 && (n == null || whole(n) === cleanParts[0].n)) cleanParts.length = 0;
  const total = n == null && cleanParts.length ? sumOf(cleanParts) : whole(n);
  if (!Number.isFinite(total)) throw new TypeError(`count(${what}): n이 수가 아닙니다`);
  const sameUnit = cleanParts.every((part) => !part.unit || part.unit === unit);
  const partsSum = cleanParts.length && sameUnit ? sumOf(cleanParts) : null;
  // 부분의 합이 전체와 다르면 까닭이 있어야 한다. 까닭 없이 다르면 도구가 잘못 센 것이다(시험에서 잡는다).
  if (partsSum != null && partsSum !== total && !text(overlap) && process.env.NODE_ENV === "test") {
    throw new Error(`count(${what}): 부분의 합(${partsSum})과 전체(${total})가 다른데 까닭(overlap)이 없습니다`);
  }
  // 같은 전체를 다른 갈래로 나눈 수(등급별·역할별·반별). 갈래마다 합이 전체여야 하고, 하나뿐인 칸은 나눈 것이 없어 뺀다.
  const cleanBreakdowns = (Array.isArray(breakdowns) ? breakdowns : []).map(cleanList).filter((list) => list.length > 1);
  if (process.env.NODE_ENV === "test" && !more) {
    for (const list of cleanBreakdowns) {
      if (sumOf(list) !== total) throw new Error(`count(${what}): 나눈 수의 합(${sumOf(list)})이 전체(${total})와 다릅니다`);
    }
  }
  return {
    kind: "count",
    what: text(what, 60),
    n: total,
    unit: text(unit, 6),
    ...(text(basis) ? { basis: text(basis) } : {}),
    ...(cleanParts.length ? { parts: cleanParts } : {}),
    ...(of && text(of.what) && Number.isFinite(whole(of.n)) ? { of: { what: text(of.what, 60), n: whole(of.n) } } : {}),
    ...(partsSum != null && partsSum !== total ? { partsSum, overlap: text(overlap) || "부분의 합과 다름" } : {}),
    ...(Array.isArray(names) && names.length ? { names: names.map((name) => text(name, 40)).filter(Boolean).slice(0, MAX_NAMES) } : {}),
    ...(more ? { more: true } : {}),
    ...(partsOnly && cleanParts.length ? { partsOnly: true } : {}),
    ...(cleanBreakdowns.length ? { breakdowns: cleanBreakdowns } : {}),
    ...(text(optional) ? { optional: text(optional, 20) } : {}),
    ...(basisRequired && text(basis) ? { basisRequired: true } : {}),
  };
};

/** 숫자로 세지 않는 확정 값(기준 학기, 날짜 범위, 주소). value 없이 한 줄 사실만 줄 수도 있다(원문 규정 줄 등). */
export const stated = (what, value = "") => ({ kind: "value", what: text(what, value ? 60 : 160), value: text(value, 160) });

const isFact = (fact) => fact && typeof fact === "object" && (fact.kind === "count" || fact.kind === "value") && fact.what;

/** 한 사실을 답 확인이 읽는 줄로. 「무엇: (범위 N 중) n단위(기준), 부분 a, 부분 b: 이름들」. */
export const factLine = (fact) => {
  if (!isFact(fact)) return "";
  if (fact.kind === "value") return fact.value ? `${fact.what}: ${fact.value}` : fact.what;
  const unitOf = (part) => part.unit || fact.unit;
  const scope = fact.of ? `${fact.of.what} ${fact.of.n}${fact.unit} 중 ` : "";
  const basis = fact.basis ? `(${fact.basis})` : "";
  const parts = (fact.parts || []).map((part) => `${part.label} ${part.n}${unitOf(part)}`);
  const overlap = fact.partsSum != null ? [`부분의 합 ${fact.partsSum}${fact.unit}(${fact.overlap})`] : [];
  const names = fact.names?.length ? `: ${fact.names.join(", ")}${fact.more ? " 외" : ""}` : "";
  if (fact.partsOnly) return `${fact.what}: ${parts.join(", ")}${basis}${names}`;
  const split = (fact.breakdowns || []).map((list) => list.map((part) => `${part.label} ${part.n}${unitOf(part)}`).join(", "));
  return [`${fact.what}: ${scope}${fact.n}${fact.unit}${fact.more ? " 이상" : ""}${basis}`, ...parts, ...overlap, ...split].join(", ") + names;
};

/** 답이 꼭 말할 줄: 값, 또는 수의 머리(범위 중 n, 기준, 이름). 부분은 partsOnly일 때만. */
export const requiredLine = (fact) => {
  if (!isFact(fact)) return "";
  if (fact.kind === "value" || fact.partsOnly) return factLine(fact);
  const scope = fact.of ? `${fact.of.what} ${fact.of.n}${fact.unit} 중 ` : "";
  const basis = fact.basis ? `(${fact.basis})` : "";
  const names = fact.names?.length ? `: ${fact.names.join(", ")}${fact.more ? " 외" : ""}` : "";
  return `${fact.what}: ${scope}${fact.n}${fact.unit}${fact.more ? " 이상" : ""}${basis}${names}`;
};

/** 도구 결과의 mustSay 칸 → 답이 꼭 말할 줄. 모양이 아닌 값(옛 문자열 등)은 버린다. 말해도 되고 안 해도 되는 수(optional)는 뺀다. */
export const mustSayLines = (list) => (Array.isArray(list) ? list.filter((fact) => isFact(fact) && !fact.optional).map(requiredLine).filter(Boolean) : []);

const numberToken = (n, unit) => ({ number: String(n), unit: unit || "" });

/**
 * 답 확인이 볼 줄과 그 줄에서 답이 꼭 말해야 할 숫자(tokens). 수는 센 수(n)와 범위 수(of.n)만 본다.
 * 줄의 다른 숫자(「2026 2학기 2학년 학생」의 학년도·학기·학년, 이름 속 01)는 답이 다른 말로 옮겨도 되는 문맥이다.
 * 전에는 줄의 숫자를 모두 보아, 맞는 수를 말한 답도 「2026」을 빠뜨렸다고 한 번 다시 쓰게 했다
 * (2026-12-16 기준선 7회차: ct-grade2-classes·ct-teachers-no-zero가 답은 맞는데 다시 쓰기로 4.5 Alt를 넘김).
 * 기준 학기가 지금 학기가 아니면(basisRequired) 기준 숫자도 본다. 값(value)은 줄의 숫자를 모두 본다.
 * @returns {Array<string | { line: string, tokens: Array<{ number: string, unit: string }> }>}
 */
export const mustSayChecks = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((fact) => isFact(fact) && !fact.optional)
    .map((fact) => {
      const line = requiredLine(fact).slice(0, 160);
      if (!line || fact.kind !== "count" || fact.partsOnly) return line;
      const tokens = [numberToken(fact.n, fact.unit), ...(fact.of ? [numberToken(fact.of.n, fact.unit)] : [])];
      const basis = fact.basisRequired ? factTokens(fact.basis) : [];
      return { line, tokens: [...tokens, ...basis] };
    })
    .filter(Boolean);

/**
 * 답이 말하면 맞아야 할 부분 수(partsOnly가 아닌 수의 parts). 같은 라벨이 두 번 나오면 어느 쪽인지 모르니 뺀다.
 * @returns {Array<{ label: string, n: number, unit: string }>}
 */
export const partChecks = (list) => {
  const parts = (Array.isArray(list) ? list : [])
    .filter((fact) => isFact(fact) && fact.kind === "count" && !fact.partsOnly)
    .flatMap((fact) => [...(fact.optional ? [{ label: fact.optional, n: fact.n }] : []), ...(fact.parts || []), ...(fact.more ? [] : (fact.breakdowns || []).flat())].map((part) => ({ label: part.label, n: part.n, unit: part.unit || fact.unit })));
  const seen = new Map();
  for (const part of parts) seen.set(part.label, (seen.get(part.label) || 0) + 1);
  return parts.filter((part) => seen.get(part.label) === 1 && part.label.length >= 2);
};

/** 결과에 붙일 mustSay 칸. 빈 목록이면 칸을 만들지 않는다. */
export const withMustSay = (facts) => {
  const list = (Array.isArray(facts) ? facts : []).filter(isFact);
  return list.length ? { mustSay: list } : {};
};
