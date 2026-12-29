/**
 * 바깥 AI로 나가는 요청에서 사람을 가린다(DB 없음).
 *
 * 2026-12-20 휴대폰 확인: 응답 화면 요청에 「학생 이름은 가렸어요」라고 적고도 응답자 이름과 로그인 아이디가 그대로 나갔다.
 * 까닭은 가릴 사람을 「이 학기 학생 이름」 목록 하나로만 정한 것이다. 화면에는 교사·관리자·학기 밖 사용자도 있고,
 * 이름 말고 아이디도 사람을 가리킨다. 그래서 가릴 사람은 학원 사용자 전체(이름과 아이디)로 정하고,
 * 한 사람의 이름과 아이디는 같은 별칭(「학생1」·「교사1」·「사람1」)으로 바꾼다. 별칭 표는 서버에만 두고
 * 답을 받을 때 이름으로 되돌린다(restoreAliases). 모든 길(문서·활동·스킬·그림·조사)이 이 하나를 쓴다.
 */

/** 한글 음절 범위(이름 경계 판단용, 사용자 말 판정 아님). */
const SYLLABLES = "\\uAC00-\\uD7A3";
const hasSyllable = (text) => [...text].some((ch) => ch >= "\uAC00" && ch <= "\uD7A3");
const PREFIX = { student: "학생", teacher: "교사" };
const OTHER = "사람";
/** 이보다 짧은 아이디는 낱말과 헷갈려 가리지 않는다. */
const ID_MIN = 4;

const textOf = (value) => (typeof value === "string" ? value.trim() : "");
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 가릴 사람 목록을 정리한다. 같은 사람(같은 아이디)이 여러 번 있으면 학생 > 교사 > 그 밖 순으로 역할을 고른다.
 * @param {Array<{ name?: string, userId?: string, role?: string }>} rows
 */
export const peopleList = (rows = []) => {
  const rank = (role) => (role === "student" ? 0 : role === "teacher" ? 1 : 2);
  const byKey = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const name = textOf(row?.name).replace(/\s+/g, "");
    const userId = textOf(row?.userId);
    if (name.length < 2 && userId.length < ID_MIN) continue;
    const key = userId || `name:${name}`;
    const prev = byKey.get(key);
    if (!prev || rank(row?.role) < rank(prev.role)) byKey.set(key, { name: name.length >= 2 ? name : "", userId: userId.length >= ID_MIN ? userId : "", role: row?.role || "" });
  }
  return [...byKey.values()];
};

/** 글 안에서 한 조각(이름 또는 아이디)을 찾는 정규식 조각. 두 글자 한글 이름은 앞뒤가 한글이 아닐 때만. */
const tokenPattern = (token, kind) => {
  const body = escapeRegex(token);
  if (kind === "id") return `(?<![A-Za-z0-9_.@-])${body}(?![A-Za-z0-9_])`;
  if (token.length < 3 && hasSyllable(token)) return `(?<![${SYLLABLES}])${body}(?![${SYLLABLES}])`;
  return body;
};

/**
 * 글의 사람 이름·아이디를 별칭으로 바꾼다. aliases(이름 → 별칭)는 이어서 쓰고 채운다.
 * @param {string} text
 * @param {Array<{ name: string, userId: string, role: string }>} people peopleList 결과
 * @param {Record<string, string>} [aliases]
 * @returns {{ text: string, masked: number, aliases: Record<string, string> }}
 */
export const hidePeople = (text, people = [], aliases = {}) => {
  const raw = String(text ?? "");
  const tokens = [];
  for (const person of people) {
    if (person.name) tokens.push({ token: person.name, kind: "name", person });
    if (person.userId) tokens.push({ token: person.userId, kind: "id", person });
  }
  const present = tokens.filter(({ token }) => raw.includes(token)).sort((a, b) => b.token.length - a.token.length);
  if (!present.length) return { text: raw, masked: 0, aliases };
  const owner = new Map(present.map((entry) => [entry.token, entry]));
  const re = new RegExp(present.map(({ token, kind }) => tokenPattern(token, kind)).join("|"), "g");
  // 글에 이미 있는 별칭 꼴(앞 요청에서 되돌리지 못한 「학생1」 등)과 겹치지 않게 번호를 고른다. 겹치면 답을 되돌릴 때
  // 그 글자가 다른 사람 이름으로 바뀐다(2026-12-22 #DPNVR: 받은 초안을 다시 맡길 때 「학생1」이 문서에 남아 있었다).
  const used = new Set([...Object.values(aliases), ...aliasLikeIn(raw)]);
  const aliasOf = (person) => {
    const key = person.name || person.userId;
    if (aliases[key]) return aliases[key];
    const prefix = PREFIX[person.role] || OTHER;
    let n = 1;
    while (used.has(`${prefix}${n}`)) n += 1;
    aliases[key] = `${prefix}${n}`;
    used.add(aliases[key]);
    return aliases[key];
  };
  let masked = 0;
  const out = raw.replace(re, (match) => {
    const entry = owner.get(match);
    if (!entry) return match;
    masked += 1;
    return aliasOf(entry.person);
  });
  return { text: out, masked, aliases };
};

/** 별칭을 원래 이름으로(긴 별칭부터: 「학생12」가 「학생1」보다 먼저). 아이디였던 자리도 이름으로 돌아온다. */
/** 글에 든 별칭 꼴(학생1·교사2·사람3). 「」 안의 것은 요청문의 안내 줄(request.js NAME_LINE)이 든 예라 세지 않는다. */
const ALIAS_LIKE = new RegExp(`(?<!「)(?:${PREFIX.student}|${PREFIX.teacher}|${OTHER})\\d+`, "g");
export const aliasLikeIn = (text) => String(text ?? "").match(ALIAS_LIKE) || [];

/** 답을 되돌린 뒤에도 남은 별칭 꼴(이번 요청의 표에 없는 것). 화면이 알린다. */
export const leftoverAliases = (text, aliases = {}) => {
  const known = new Set(Object.values(aliases || {}));
  return [...new Set(aliasLikeIn(text))].filter((alias) => !known.has(alias));
};

export const restoreAliases = (text, aliases = {}) =>
  Object.entries(aliases || {})
    .sort((a, b) => b[1].length - a[1].length)
    .reduce((out, [name, alias]) => out.split(alias).join(name), String(text ?? ""));
