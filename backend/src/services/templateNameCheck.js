/**
 * 이름 검사(#2801): 템플릿을 학원 안팎으로 나누기 전에 본문에 든 사람 정보를 찾아 보여 준다.
 * 변환기는 사람 「칸」(결재자·회람 대상·작성자)을 빼지만, 글 안에 손으로 적은 이름·연락처는 알지 못한다. 그것을 여기서 찾는다.
 *
 * 찾는 것:
 *  - 그 학원 사용자의 이름·아이디(본문 글 안에 그대로 든 것).
 *    두 글자 이하의 이름과 역할 낱말(교사·학생·관리자 …)과 같은 이름은 한글 글 사이에 낀 자리에서는 찾지 않는다(#2809, `isLooseName`).
 *  - 전화번호·이메일·주민등록번호 모양의 글자
 * 찾는 곳: 템플릿의 이름·설명과 본문의 모든 글(칸 이름, 선택지, 안내 칸, 표의 글, 보드에 담긴 활동과 문서의 본문 전체 …). 본문 모양을 종류마다 따로 알지 않고 글이면 다 본다.
 * 막지 않는다 — 찾은 것을 보여 주고, 고칠지 그대로 진행할지는 사람이 고른다(controllers/templates.js의 이름 검사 문턱).
 */
import { User } from "../models/index.js";

/** 응답에 싣는 줄 수의 상한. 넘는 것은 수(total)로만 알린다. */
export const NAME_CHECK_MAX_FINDINGS = 50;
/** 사용자 이름·아이디가 이보다 짧으면 찾지 않는다(한 글자 이름은 어느 글에나 걸린다). */
const MIN_NAME_LENGTH = 2;
const MIN_ID_LENGTH = 3;
/**
 * 역할 낱말(#2809). 시험 계정에 흔한 이름(「교사」·「학생」·「관리자」)이라 양식의 보통 글(「담당 교사」)마다 걸렸다.
 * 이름이 이 낱말과 같으면 짧은 이름과 같은 규칙으로 본다(`standsApart`).
 */
const ROLE_WORDS = new Set(["교사", "학생", "관리자", "담임", "부담임", "학부모", "부모", "보호자", "선생", "선생님", "교장", "교감", "교직원", "직원", "강사", "멘토", "멘티", "소유자", "운영자", "원장", "회원", "사용자"]);
/** 짧은 이름으로 보는 길이. 이보다 길면 전과 같이 글 안 어디에 있든 찾는다. */
const LOOSE_NAME_MAX_LENGTH = 2;
/** 찾은 글자 앞뒤로 보여 줄 글자 수 */
const EXCERPT_RADIUS = 14;

/**
 * 모양으로 찾는 것. 앞의 것이 먼저 자리를 차지한다(주민등록번호 안의 숫자를 전화번호로 또 세지 않는다).
 * 숫자·영문에 붙어 있는 것은 더 긴 번호·식별자의 일부라 보지 않는다.
 */
const SHAPES = Object.freeze([
  { type: "rrn", pattern: /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[-\s]?[1-8]\d{6}(?!\d)/g },
  // 앞을 낱말의 처음으로 묶고 길이를 막는다: 「@」 없는 긴 글자 줄을 자리마다 다시 훑지 않는다
  { type: "email", pattern: /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63})+/g },
  // 휴대 전화(010-1234-5678, 01012345678, +82 10-1234-5678)와 구분 글자가 있는 지역 번호(02-123-4567, (041) 123-4567)
  { type: "phone", pattern: /(?<![\dA-Za-z])(?:\+82[-.\s]?1[016789]|01[016789])[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)|(?<![\dA-Za-z])0\d{1,2}[-.)]\s?\d{3,4}[-.\s]\d{4}(?!\d)/g },
]);

/**
 * 글이 아닌 값: 그림(값 전체가 data URI)과 번호(ObjectId·UUID). 번호 안의 숫자가 전화번호로 걸리지 않게 한다.
 * 「data:」로 시작해도 뒤에 글이 이어지면 글이다(#2822: 문서 본문은 처음부터 끝까지 본다).
 */
const NOT_TEXT = /^(?:data:\S*$|[0-9a-f]{24}$|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$)/i;
/** 글 안에 통째로 든 그림·파일(data URI). */
const INLINE_DATA = /data:[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;[a-z0-9=._-]+)*,[A-Za-z0-9+/=%_.~-]*/gi;
/** 띄어쓰기 없이 이보다 긴 값은 사람이 쓴 글이 아니라 담아 둔 자료(그림·묶은 글자)로 본다. */
const BLOB_MIN_LENGTH = 2000;
const isText = (value) => value.trim() !== "" && !NOT_TEXT.test(value) && !(value.length > BLOB_MIN_LENGTH && !/\s/.test(value));
/** 「어디에서」로 쓸, 가장 가까운 이름 칸 */
const NAME_KEYS = Object.freeze(["label", "title", "name"]);
const isWordChar = (char) => char !== undefined && /[0-9A-Za-z]/.test(char);
/** 한글 음절·자모인지. 글자 번호로 견준다(완성형 가~힣, 호환 자모 ㄱ~ㅣ). */
const isHangul = (char) => char !== undefined && ((char >= "\uAC00" && char <= "\uD7A3") || (char >= "\u3131" && char <= "\u318E"));
const isSpace = (char) => char !== undefined && char.trim() === "";

/** 다른 낱말로도 흔히 쓰이는 이름인지: 두 글자 이하이거나 역할 낱말과 같다. */
const isLooseName = (needle) => needle.length <= LOOSE_NAME_MAX_LENGTH || ROLE_WORDS.has(needle);

/**
 * 한글 글에서 떨어져 있는 자리인지: 빈칸을 건너 가장 가까운 앞·뒤 글자가 모두 한글이 아니다(글의 처음·끝도 된다).
 * 「담당 교사」의 「교사」는 앞 글자가 「당」이라, 「김교사 선생님께」의 「교사」는 「김」에 붙어 있어 떨어진 자리가 아니다.
 * 「작성: 교사」·「교사 / 010」·칸에 그 이름만 든 글은 떨어진 자리다.
 */
const standsApart = (text, start, end) => {
  let before = start - 1;
  while (isSpace(text[before])) before -= 1;
  let after = end;
  while (isSpace(text[after])) after += 1;
  return !isHangul(text[before]) && !isHangul(text[after]);
};

/**
 * 값 안의 글을 「어디에서」(가장 가까운 칸·양식 이름)와 함께 모은다. `_id` 칸과 글이 아닌 값은 건너뛴다.
 * @param {unknown} value
 * @param {string} [where]
 * @param {{ text: string, where: string }[]} [found]
 */
export const collectTexts = (value, where = "", found = []) => {
  if (typeof value === "string") {
    // 글 안에 통째로 든 그림(#2822: 문서 본문)은 빈칸으로 바꾸고 나머지 글을 본다 — 그림의 글자가 번호로 걸리지 않고, 긴 그림 때문에 글이 통째로 건너뛰어지지 않는다
    const text = value.includes("data:") ? value.replace(INLINE_DATA, " ") : value;
    if (isText(text)) found.push({ text, where });
  } else if (Array.isArray(value)) {
    for (const item of value) collectTexts(item, where, found);
  } else if (value && typeof value === "object") {
    const nameKey = NAME_KEYS.find((key) => typeof value[key] === "string" && value[key].trim());
    const inner = nameKey ? value[nameKey].trim() : where;
    for (const [key, item] of Object.entries(value)) if (key !== "_id") collectTexts(item, inner, found);
  }
  return found;
};

/** 주민등록번호는 찾았다는 것만 알리고 뒷자리는 응답에 싣지 않는다. */
const shownText = (type, text) => (type === "rrn" ? `${text.slice(0, 6)}-${text.replace(/\D/g, "").slice(6, 7)}******` : text);

/**
 * 사용자 이름·아이디를 길이마다 묶는다. 글 위로 그 길이의 창을 밀어 가며 찾으므로 사용자 수와 상관없이 「글 길이 × 길이 종류」만큼만 든다.
 * @param {{ userId?: string, userName?: string }[]} people
 * @returns {Map<number, Map<string, "userName"|"userId">>}
 */
const needlesByLength = (people) => {
  const byLength = new Map();
  const add = (type, raw, minLength) => {
    const needle = String(raw ?? "").trim().toLowerCase();
    if (needle.length < minLength) return;
    if (!byLength.has(needle.length)) byLength.set(needle.length, new Map());
    // 이름과 아이디가 같은 글자면 이름으로 알린다
    if (!byLength.get(needle.length).has(needle)) byLength.get(needle.length).set(needle, type);
  };
  for (const person of people) add("userName", person.userName, MIN_NAME_LENGTH);
  for (const person of people) add("userId", person.userId, MIN_ID_LENGTH);
  return byLength;
};

/** 한 글에서 찾은 자리들: { type, start, end }. 겹치는 자리는 먼저 찾은 것만 남긴다. */
const hitsIn = (text, byLength) => {
  const hits = [];
  const taken = (start, end) => hits.some((hit) => start < hit.end && end > hit.start);
  for (const { type, pattern } of SHAPES) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      if (!taken(start, end)) hits.push({ type, start, end });
    }
  }
  const lower = text.toLowerCase();
  // 긴 것부터: 「김철수」가 있으면 그 안의 「김철」을 또 알리지 않는다
  for (const length of [...byLength.keys()].sort((a, b) => b - a)) {
    const needles = byLength.get(length);
    for (let start = 0; start + length <= lower.length; start += 1) {
      const type = needles.get(lower.slice(start, start + length));
      if (!type) continue;
      const end = start + length;
      // 영문·숫자로 된 이름·아이디는 더 긴 낱말의 일부면 그 사람이 아니다(「kim」과 「kimchi」)
      const insideWord = (isWordChar(lower[start]) && isWordChar(lower[start - 1])) || (isWordChar(lower[end - 1]) && isWordChar(lower[end]));
      // 짧은 이름·역할 낱말과 같은 이름은 한글 글에서 떨어진 자리에서만 그 사람으로 본다
      const partOfProse = type === "userName" && isLooseName(lower.slice(start, end)) && !standsApart(lower, start, end);
      if (!insideWord && !partOfProse && !taken(start, end)) hits.push({ type, start, end });
    }
  }
  return hits.sort((a, b) => a.start - b.start);
};

/**
 * 글들에서 사람 정보를 찾는다(DB를 읽지 않는다).
 * @param {{ text: string, where: string }[]} texts
 * @param {{ userId?: string, userName?: string }[]} people 그 학원의 사용자
 * @returns {{ findings: { type: "rrn"|"email"|"phone"|"userName"|"userId", text: string, where: string, excerpt: string, count: number }[], total: number }}
 *   같은 종류의 같은 글자는 한 줄로 묶고 나온 수(count)를 센다. total은 묶은 줄 수(상한을 넘으면 findings보다 크다)
 */
export const scanTexts = (texts, people) => {
  const byLength = needlesByLength(people);
  const byKey = new Map();
  for (const { text, where } of texts) {
    for (const { type, start, end } of hitsIn(text, byLength)) {
      const shown = shownText(type, text.slice(start, end));
      const key = `${type}:${shown.toLowerCase()}`;
      const known = byKey.get(key);
      if (known) {
        known.count += 1;
        continue;
      }
      const before = text.slice(Math.max(0, start - EXCERPT_RADIUS), start);
      const after = text.slice(end, end + EXCERPT_RADIUS);
      byKey.set(key, { type, text: shown, where, excerpt: `${before}${shown}${after}`.replace(/\s+/g, " ").trim(), count: 1 });
    }
  }
  const all = [...byKey.values()];
  return { findings: all.slice(0, NAME_CHECK_MAX_FINDINGS), total: all.length };
};

/**
 * 템플릿(이름·설명·본문)에 든 사람 정보를 찾는다. 사용자는 템플릿을 만든 학원의 것이다 — 소유자가 올릴 때도 같은 학원으로 찾아 같은 결과가 나온다.
 * @param {{ academyId: string, title?: string, description?: string, payload: unknown }} template
 * @returns {Promise<ReturnType<typeof scanTexts>>}
 */
export const checkTemplateNames = async ({ academyId, title, description, payload }) => {
  const people = await User(String(academyId)).find({}).select("userId userName").lean();
  // 이름·설명은 본문에도 그대로 들어 있다. 같은 글은 한 번만 본다(수가 부풀지 않게)
  const seen = new Set();
  const texts = collectTexts({ title, description, payload }).filter(({ text }) => !seen.has(text) && seen.add(text));
  return scanTexts(texts, people);
};
