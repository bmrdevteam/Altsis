/**
 * 양식 응답 초안의 결재·회람 칸(#868 #829).
 *
 * 화면은 결재 칸마다 people(지정 단계 번호·이름, 고정 결재자, 회람 방식, 결재·회람 후보)을 보낸다.
 * 모델은 「몇 번째 지정 단계에 누구」만 이름으로 쓰고, 여기서 화면이 보낸 후보로 사람을 찾는다.
 * 결과는 { kind: "people", steps, circulation, unresolved }이고, 결재 값(고정 단계 포함)은 화면이 결재선에 맞춰 짓는다.
 * 예전에는 모델이 결재 값 전체를 JSON으로 썼고 후보가 보드 회원뿐이라, 고정 단계가 빠지거나 결재자가 지정되지 않았다.
 */

/** userSelect·옛 결재 값의 사람 찾기: userId·oid가 같은 후보 */
export const findCandidate = (candidates, raw) => {
  const list = Array.isArray(candidates) ? candidates : [];
  if (!raw || typeof raw !== "object") {
    const id = String(raw || "").trim();
    if (!id) return null;
    return list.find((c) => c.userId === id || String(c.user) === id) || null;
  }
  const userId = String(raw.userId || "").trim();
  const user = String(raw.user || "").trim();
  return (
    list.find(
      (c) =>
        (userId && c.userId === userId) ||
        (user && String(c.user) === user) ||
        (userId && String(c.user) === userId)
    ) || null
  );
};

const HONORIFICS = ["선생님", "님"];
const MAX_CANDIDATES = 80;

const stripHonorific = (name) => {
  const t = String(name || "").trim();
  for (const h of HONORIFICS) {
    if (t.length > h.length && t.endsWith(h)) return t.slice(0, -h.length).trim();
  }
  return t;
};

const clean = (u) => ({
  user: String(u.user || ""),
  userId: String(u.userId || ""),
  userName: String(u.userName || u.userId || ""),
});

const isHangul = (ch) => {
  const code = ch.charCodeAt(0);
  return code >= 0xac00 && code <= 0xd7a3;
};
const hangulOnly = (text) => [...String(text || "")].filter(isHangul).join("");

/**
 * 모델이 한글 이름 사이에 다른 글자를 섞어 쓴 경우(「관리er」「관리5자」, #1313).
 * 한글 이름에 영문·숫자가 섞였을 때만, 한글만 남긴 이름과 같거나 그것으로 시작하는 후보가 한 명이면 그 사람이다.
 */
const garbledMatch = (list, name) => {
  const chars = [...name].filter((ch) => ch.trim());
  if (!chars.some(isHangul) || chars.every(isHangul)) return null;
  const core = hangulOnly(name);
  if (core.length < 2) return null;
  const same = list.filter((c) => hangulOnly(c.userName) === core);
  if (same.length) return same.length === 1 ? same[0] : null;
  const starts = list.filter((c) => hangulOnly(c.userName).startsWith(core));
  return starts.length === 1 ? starts[0] : null;
};

/**
 * 이름·아이디로 후보 한 명을 찾는다. 같은 이름이 여럿이거나 없으면 null.
 * 「관리자뮤즈 선생님」처럼 호칭이 붙어도 찾는다.
 */
export const findPerson = (candidates, raw) => {
  const list = (Array.isArray(candidates) ? candidates : []).filter((c) => c?.userId);
  const byKey = findCandidate(list, raw);
  if (byKey) return clean(byKey);
  const asText =
    raw && typeof raw === "object" ? raw.userName || raw.name || raw.userId : raw;
  const name = stripHonorific(asText);
  if (!name) return null;
  const lower = name.toLowerCase();
  const exact = list.filter(
    (c) => String(c.userName || "").trim() === name || String(c.userId).toLowerCase() === lower
  );
  if (exact.length === 1) return clean(exact[0]);
  if (exact.length > 1) return null;
  const partial = list.filter((c) => {
    const n = String(c.userName || "").trim();
    return n && (n.includes(name) || name.includes(n));
  });
  if (partial.length === 1) return clean(partial[0]);
  if (partial.length > 1) return null;
  const garbled = garbledMatch(list, name);
  return garbled ? clean(garbled) : null;
};

const pickableSteps = (people) => (Array.isArray(people?.steps) ? people.steps : []);
const pickableCirculation = (people) => people?.circulation?.mode === "pick";

/** 화면이 people을 보냈고 Alter가 고를 자리가 있는 결재·회람 칸 */
export const isPeopleField = (field) =>
  (field?.type === "approval" || field?.type === "circulation") &&
  !!field?.people &&
  (pickableSteps(field.people).length > 0 || pickableCirculation(field.people));

const namesText = (list) =>
  (Array.isArray(list) ? list : [])
    .slice(0, MAX_CANDIDATES)
    .map((u) => `${u.userName}(${u.userId})`)
    .join(", ") || "(없음)";

/** 프롬프트의 필드 설명 뒤에 붙는 결재선·회람·후보 줄 */
export const describePeopleForPrompt = (field) => {
  if (!isPeopleField(field)) return "";
  const p = field.people;
  const lines = [];
  const steps = pickableSteps(p);
  if (steps.length) {
    const picks = steps
      .map((s) => `${s.no}) ${s.label} (지금: ${s.current || "지정 안 함"})`)
      .join(" · ");
    const fixed = (p.fixed || []).map((s) => `${s.label}: ${s.name}`).join(", ");
    lines.push(`  지정 단계: ${picks}${fixed ? ` / 고정(바꿀 수 없음): ${fixed}` : ""}`);
    lines.push(`  결재 후보: ${namesText(p.approvalCandidates)}`);
  }
  if (p.circulation) {
    const cur = (p.circulation.current || []).join(", ") || "없음";
    lines.push(
      pickableCirculation(p)
        ? `  회람: 지정 가능 (지금: ${cur})\n  회람 후보: ${namesText(p.circulationCandidates)}`
        : `  회람: 고정 (${cur})`
    );
  }
  return `\n${lines.join("\n")}`;
};

// 사람은 후보 줄 「이름(아이디)」의 아이디로 쓰게 한다: 한글 이름은 저가 모델이 「관리er」처럼 깨뜨려 쓴다(#1313).
export const PEOPLE_TYPE_RULES = `- approval: JSON {"steps":{"1":"아이디"},"circulation":["아이디"]} — 숫자는 「지정 단계」 번호, 아이디는 결재·회람 후보 「이름(아이디)」의 괄호 안 아이디 그대로. circulation: JSON ["아이디", ...] (회람 후보에서)
- approval·circulation은 응답자 요청·자료에 나온 사람만 쓰세요. 단계를 말하지 않고 결재자 한 명만 말하면 1번에 넣으세요. 사람을 말하지 않았으면 그 필드는 출력하지 마세요.`;

const asList = (raw) =>
  Array.isArray(raw) ? raw : raw == null || raw === "" ? [] : [raw];

/** 모델이 쓴 결재 단계 → [{no, who}] (번호·라벨·배열·한 사람 모두 받는다) */
const stepEntries = (raw, steps) => {
  const byLabel = (key) =>
    steps.find((s) => String(s.label).trim() === String(key).trim())?.no;
  if (typeof raw === "string") return [{ no: 1, who: raw }];
  if (Array.isArray(raw)) {
    return raw.map((item, i) => {
      if (!item || typeof item !== "object") return { no: i + 1, who: item };
      const no = Number(item.no) || byLabel(item.label) || i + 1;
      return { no, who: item.approver ?? item.name ?? item.userName ?? item };
    });
  }
  if (raw && typeof raw === "object") {
    return Object.entries(raw).map(([key, who]) => ({
      no: Number(key) || byLabel(key) || 0,
      who,
    }));
  }
  return [];
};

const personLabel = (who) =>
  String(who && typeof who === "object" ? who.userName || who.name || who.userId || "" : who || "").trim();

/**
 * 모델 출력 → { kind: "people", steps, circulation, unresolved } 또는 null.
 * @param {{type: string, people: object}} field
 */
export const resolvePeopleDraft = (field, raw) => {
  if (!isPeopleField(field)) return null;
  const p = field.people;
  const steps = pickableSteps(p);
  const unresolved = [];
  const draft = { kind: "people" };
  const circRaw =
    field.type === "circulation" ? raw : raw && typeof raw === "object" && !Array.isArray(raw) ? raw.circulation : null;
  if (field.type === "approval" && steps.length) {
    const stepsRaw =
      raw && typeof raw === "object" && !Array.isArray(raw) && ("steps" in raw || "circulation" in raw)
        ? raw.steps
        : raw;
    const picked = [];
    for (const { no, who } of stepEntries(stepsRaw, steps)) {
      const step = steps.find((s) => s.no === no);
      if (!step || !personLabel(who)) continue;
      const approver = findPerson(p.approvalCandidates, who);
      if (approver) picked.push({ no, label: step.label, approver });
      else unresolved.push(personLabel(who));
    }
    if (picked.length) draft.steps = picked;
  }
  if (pickableCirculation(p) && circRaw != null) {
    const users = [];
    for (const who of asList(circRaw)) {
      const person = findPerson(p.circulationCandidates, who);
      if (person && !users.some((u) => u.userId === person.userId)) users.push(person);
      else if (!person && personLabel(who)) unresolved.push(personLabel(who));
    }
    if (users.length) draft.circulation = users;
  }
  if (unresolved.length) draft.unresolved = [...new Set(unresolved)];
  return draft.steps || draft.circulation || draft.unresolved ? draft : null;
};

/**
 * 결재·회람 칸을 정리하고 답에 붙일 문장을 돌려준다.
 * 아무도 찾지 못한 칸은 반영하지 않고(byField에서 뺀다), 찾지 못한 이름과 지정하지 않은 칸을 알린다.
 */
export const settlePeopleDrafts = (fields, byField) => {
  const notFound = [];
  const untouched = [];
  for (const f of fields || []) {
    if (!isPeopleField(f)) continue;
    const id = String(f.fieldId);
    const draft = byField[id];
    if (draft?.kind === "people") {
      notFound.push(...(draft.unresolved || []));
      if (!draft.steps && !draft.circulation) delete byField[id];
      else continue;
    }
    untouched.push(`「${f.label || "결재"}」`);
  }
  const parts = [];
  if (notFound.length) {
    parts.push(` 후보에서 찾지 못한 사람: ${[...new Set(notFound)].map((n) => `「${n}」`).join(", ")}.`);
  }
  if (untouched.length) parts.push(` 지정하지 않은 결재·회람 칸: ${untouched.join(", ")}.`);
  return parts.join("");
};

const PEOPLE_WORDS = ["결재", "회람"];
const squashText = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();
const QUOTED = /[「『"'“‘]([^」』"'”’]+)[」』"'”’]/g;

/**
 * 사용자가 칸을 일부만 골랐는가(#1313 18R). 응답 화면은 칸을 고르지 않으면 쓸 수 있는 칸 전부를 targetFieldIds로 보내서,
 * 「골랐는지」를 목록이 비었는지로만 보면 에이전트 모드에서는 늘 고른 것으로 읽어 결재·회람만 쓰기를 건너뛰었다.
 */
export const pickedSomeFields = (writableFields, targetSet) =>
  targetSet.size > 0 && (writableFields || []).some((f) => !targetSet.has(String(f.fieldId)));

/**
 * 요청이 결재·회람 칸만 말하는가(#1313). 「결재자와 회람은 관리자로 지정해 줘」에 다른 칸까지 쓰라고 하면
 * 모델이 묻지 않은 제목·본문을 지어냈다. 결재·회람(또는 그 칸 이름)과 후보 한 사람을 말하고, 다른 칸 이름이나
 * 후보 이름이 아닌 따옴표 글, 그 밖의 내용이 없으면 결재·회람 칸만 돌려준다. 애매하면 null(예전처럼 전체).
 */
export const peopleOnlyFields = (fields, message) => {
  const text = squashText(message);
  const list = Array.isArray(fields) ? fields : [];
  const people = list.filter(isPeopleField);
  if (!text || !people.length) return null;
  const others = list.filter((f) => !isPeopleField(f));
  const saysPeople =
    PEOPLE_WORDS.some((word) => text.includes(word)) ||
    people.some((f) => squashText(f.label).length >= 2 && text.includes(squashText(f.label)));
  if (!saysPeople) return null;
  if (others.some((f) => squashText(f.label).length >= 2 && text.includes(squashText(f.label)))) return null;
  const names = people.flatMap((f) =>
    [...(f.people.approvalCandidates || []), ...(f.people.circulationCandidates || [])].flatMap((c) => [
      squashText(c.userName),
      squashText(c.userId),
    ])
  );
  const quoted = [...String(message).matchAll(QUOTED)].map((m) => squashText(stripHonorific(m[1])));
  if (quoted.some((q) => q && !names.includes(q))) return null;
  // 사람을 실제로 말했고, 결재·회람·사람 이름·결재 단계 이름·「지정해 줘」 같은 말을 빼면 남는 말이 거의 없을 때만.
  // 「결재자는 관리자로 하고 지출결의 써 줘」처럼 내용을 같이 부탁하면 예전처럼 전체를 쓴다.
  // 남은 낱말 수만 세면 「부장과 교감·연구소장 두 단계 모두」처럼 단계를 풀어 말한 요청이 전체로 떨어졌다(#1313 20라운드).
  const words = String(message).split(/[\s,.!?·/]+/).map(squashText).filter(Boolean);
  if (!words.some((word) => names.some((n) => n.length >= 2 && word.includes(n)))) return null;
  if (words.some(asksContent)) return null;
  const pieces = [...PEOPLE_WORDS, ...names, ...stepLabels(people)].filter((n) => n.length >= 2).sort((a, b) => b.length - a.length);
  const leftover = words.filter((word) => !isAssignWord(pieces.reduce((rest, piece) => rest.split(piece).join(""), word)));
  if (leftover.length > 2) return null;
  return people;
};

/** 결재 칸의 단계 이름(부장·교감·연구소장). 「교감·연구소장」처럼 묶인 이름은 나눠서도. */
const stepLabels = (people) =>
  people.flatMap((f) => [...(f.people?.steps || []), ...(f.people?.fixed || [])].flatMap((s) => [squashText(s.label), ...String(s.label || "").split(/[·/,\s]+/).map(squashText)]));

/** 내용을 써 달라는 말. 있으면 결재·회람만 쓰지 않는다. */
const CONTENT_ASK = ["써", "쓰", "작성", "채워", "채우", "내용", "제목", "기안문", "본문", "초안", "붙여", "첨부", "요약", "정리"];
const asksContent = (word) => CONTENT_ASK.some((piece) => word.includes(piece));
/** 사람·단계 이름을 뗀 뒤 남아도 되는 지정하는 말(「칸은」「두 단계 모두」「지정해 줘」). 긴 것부터 뗀다. */
const ASSIGN = ["주세요", "그리고", "지정", "정해", "넣어", "바꿔", "바꾸", "하고", "해줘", "단계", "모두", "전부", "각각", "모든", "사람", "주시", "으로", "칸", "두", "둘", "세", "다", "넣", "해", "줘", "및", "자", "분", "님", "로", "은", "는", "이", "가", "을", "를", "과", "와", "도", "에", "의"];
const isAssignWord = (rest) => !ASSIGN.reduce((left, piece) => left.split(piece).join(""), rest);
