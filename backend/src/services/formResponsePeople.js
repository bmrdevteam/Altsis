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
  return partial.length === 1 ? clean(partial[0]) : null;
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

export const PEOPLE_TYPE_RULES = `- approval: JSON {"steps":{"1":"이름"},"circulation":["이름"]} — 숫자는 「지정 단계」 번호, 이름은 결재·회람 후보의 이름 그대로. circulation: JSON ["이름", ...] (회람 후보에서)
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
