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
 */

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
 */
export const count = ({ what, n, unit = "명", basis = "", parts = [], of = null, overlap = "", names = [], more = false, partsOnly = false }) => {
  const cleanParts = (Array.isArray(parts) ? parts : [])
    .map((part) => ({ label: text(part?.label, 40), n: whole(part?.n), ...(part?.unit ? { unit: text(part.unit, 6) } : {}) }))
    .filter((part) => part.label && Number.isFinite(part.n))
    .slice(0, MAX_PARTS);
  const total = n == null && cleanParts.length ? sumOf(cleanParts) : whole(n);
  if (!Number.isFinite(total)) throw new TypeError(`count(${what}): n이 수가 아닙니다`);
  const sameUnit = cleanParts.every((part) => !part.unit || part.unit === unit);
  const partsSum = cleanParts.length && sameUnit ? sumOf(cleanParts) : null;
  // 부분의 합이 전체와 다르면 까닭이 있어야 한다. 까닭 없이 다르면 도구가 잘못 센 것이다(시험에서 잡는다).
  if (partsSum != null && partsSum !== total && !text(overlap) && process.env.NODE_ENV === "test") {
    throw new Error(`count(${what}): 부분의 합(${partsSum})과 전체(${total})가 다른데 까닭(overlap)이 없습니다`);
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
  return [`${fact.what}: ${scope}${fact.n}${fact.unit}${fact.more ? " 이상" : ""}${basis}`, ...parts, ...overlap].join(", ") + names;
};

/** 도구 결과의 mustSay 칸 → 답 확인 줄. 모양이 아닌 값(옛 문자열 등)은 버린다. */
export const mustSayLines = (list) => (Array.isArray(list) ? list.filter(isFact).map(factLine).filter(Boolean) : []);

/** 결과에 붙일 mustSay 칸. 빈 목록이면 칸을 만들지 않는다. */
export const withMustSay = (facts) => {
  const list = (Array.isArray(facts) ? facts : []).filter(isFact);
  return list.length ? { mustSay: list } : {};
};
