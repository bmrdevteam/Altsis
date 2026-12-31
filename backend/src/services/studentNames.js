/**
 * AI 회사로 보내는 글에서 학생 이름을 찾는다(DB 없음). 별칭을 붙이고 되돌리는 일은 aiPrivacy.js가 한다.
 *
 * 이름과 함께 성을 뺀 이름도 찾는다. 교사는 「민준이가 발표함」, 「민준이 부분을 고쳐 줘」라고 쓰므로, 이름만 가리면
 * 모델이 「민준」과 「[학생1]」이 같은 사람인 줄 모른다. 다만 「지원」, 「수정」처럼 보통 말인 이름이 많아
 * 1) 성까지 적힌 이름이 같은 요청에 있고 2) 사람을 부르는 꼴(민준이, 수아가, 민준 학생)일 때만 찾는다.
 * 보통 말을 잘못 가려도 답에서 그대로 되돌리므로 글은 바뀌지 않는다.
 */
const HANGUL = "\\uAC00-\\uD7A3";
const LATIN = "A-Za-z\\u00C0-\\u024F";
const COMPOUND_SURNAMES = new Set("남궁 황보 제갈 사공 선우 독고 서문 동방".split(" "));
/** 시험 계정에 흔한, 사람을 가리키지 않는 이름 */
const NOT_NAMES = new Set("학생 교사 선생님 관리자 학부모 테스트".split(" "));
const AFTER_CONSONANT = "이(?:가|는|를|의|랑|도|와|네|만|에게|한테|처럼)?";
const AFTER_VOWEL = "(?:가|는|를|의|랑|도|와|야|네|만|에게|한테|처럼)";
const AFTER_FULL_NAME = "(?:은|는|이|가|을|를|의|과|와|도|만|에게|한테|처럼|님|군|양)?";
const TITLES = "\\s?(?:학생|군|양)";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const compact = (value) => String(value ?? "").replace(/\s+/g, "");
const isHangul = (value) => new RegExp(`^[${HANGUL}]+$`).test(value);
const endsInConsonant = (value) => (value.charCodeAt(value.length - 1) - 0xac00) % 28 > 0;

const givenNameOf = (name) => name.slice(name.length > 3 && COMPOUND_SURNAMES.has(name.slice(0, 2)) ? 2 : 1);

/** 성과 이름 사이, 영문 낱말 사이의 빈칸은 있어도 없어도 같은 이름이다. */
const fullNamePattern = (name) => {
  const key = compact(name);
  if (!isHangul(key)) return `(?<![${LATIN}])${name.trim().split(/\s+/).map(escapeRegex).join("\\s*")}(?![${LATIN}])`;
  if (key.length > 2) return `${key[0]}\\s?${key.slice(1)}`;
  return `(?<![${HANGUL}])${key}(?=${AFTER_FULL_NAME}(?![${HANGUL}]))`; // 두 글자 이름은 다른 낱말의 일부일 때가 많다
};

const givenNamePattern = (given) =>
  `(?<![${HANGUL}])${given}(?=(?:${endsInConsonant(given) ? AFTER_CONSONANT : AFTER_VOWEL}|${TITLES})(?![${HANGUL}]))`;

/**
 * 이 글에 나온 학생 이름을 찾는 것을 만든다. 나온 이름이 없으면 null.
 * @param {string} written 보낼 글 전체
 * @param {string[]} names 학원 학생의 이름
 * @returns {{ pattern: RegExp, read: (match: string) => { name?: string, given?: string, short?: string } } | null}
 *   read: 찾은 글자가 누구인지. 성을 뺀 이름을 두 사람이 함께 쓰면 name이 없다. short는 성까지 적힌 이름에서 성을 뺀 것(뺄 수 없으면 이름 그대로).
 */
export const findStudentNames = (written, names = []) => {
  const text = compact(written);
  const full = new Map();
  for (const raw of names) {
    const key = compact(raw);
    if (key.length > 1 && !NOT_NAMES.has(key) && text.includes(key)) full.set(key, String(raw).trim());
  }
  if (!full.size) return null;

  const given = new Map(); // 성을 뺀 이름 → 그 이름의 학생(둘이면 "")
  for (const [key, name] of full) {
    if (!isHangul(key) || key.length < 3) continue;
    const short = givenNameOf(key);
    if (!full.has(short)) given.set(short, given.has(short) ? "" : name);
  }
  const longestFirst = (a, b) => b.length - a.length;
  const patterns = [
    ...[...full.keys()].sort(longestFirst).map((key) => fullNamePattern(full.get(key))),
    ...[...given.keys()].sort(longestFirst).map(givenNamePattern),
  ];
  return {
    pattern: new RegExp(patterns.join("|"), "g"),
    read: (match) => {
      const key = compact(match);
      return full.has(key) ? { name: full.get(key), short: isHangul(key) && key.length > 2 ? givenNameOf(key) : full.get(key) } : { given: key, name: given.get(key) || undefined };
    },
  };
};
