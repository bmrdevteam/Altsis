/**
 * 화면 문맥 하나의 모양(계획 5단계). 화면이 보낸 pageContext를 도구와 대상 고르기가 같은 모양으로 읽는다.
 *
 *   { kind, label, target: { boardId, formId, postId, syllabusId }, items: [{ id, kind, title, fields }],
 *     shown, total, partial }
 *
 * - kind: 화면 종류(pageType). target: 화면이 연 대상의 id. items: 화면 목록에 보이는 항목(보드 활동·문서 탭은
 *   항목마다 id와 종류를 보낸다). partial: 화면이 보낸 목록이 전체가 아님(잘렸거나 일부만 보임).
 * - 화면 글자를 따로 해석하지 않는다. 화면마다 다른 글(요약 머리말 등)에 기대던 곳은 이 모양으로 옮긴다.
 */

const ID_RE = /^[a-f0-9]{24}$/i;
const TARGET_KEYS = ["boardId", "formId", "postId", "syllabusId"];
const ITEM_KINDS = new Set(["activity", "post", "form", "course", "row"]);

const text = (value, max = 200) => String(value ?? "").trim().slice(0, max);

/** @returns {{ id: string, kind: string, title: string, fields: Record<string, string> }} */
const itemOf = (item) => {
  const fields = item?.fields && typeof item.fields === "object" ? item.fields : {};
  return {
    id: ID_RE.test(String(item?.id || "")) ? String(item.id) : "",
    kind: ITEM_KINDS.has(item?.kind) ? item.kind : "row",
    title: text(item?.title, 200),
    fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [text(key, 60), text(value, 4000)])),
  };
};

/** 화면 문맥 하나. 무엇이 와도 같은 모양을 돌려준다(빈 화면 포함). */
export const screenOf = (pageContext) => {
  const page = pageContext && typeof pageContext === "object" ? pageContext : {};
  const snapshot = page.chatSnapshot && typeof page.chatSnapshot === "object" ? page.chatSnapshot : {};
  const items = (Array.isArray(snapshot.items) ? snapshot.items : []).map(itemOf);
  const total = Number.isInteger(snapshot.totalCount) && snapshot.totalCount >= items.length ? snapshot.totalCount : items.length;
  const target = Object.fromEntries(TARGET_KEYS.map((key) => [key, ID_RE.test(String(page[key] || "")) ? String(page[key]) : ""]));
  return {
    kind: text(page.pageType, 40) || "general",
    label: text(page.label, 120),
    target,
    items,
    shown: items.length,
    total,
    partial: Boolean(snapshot.isPartial || snapshot.truncated || total > items.length),
  };
};

/** 화면 목록에서 한 종류의 항목만(예: 보드 활동 탭의 활동). */
export const screenItems = (pageContext, kind) => screenOf(pageContext).items.filter((item) => item.kind === kind);

const NUMBER_RE = /^-?\d+(?:\.\d+)?$/;
const round = (n) => Math.round(n * 100) / 100;

/**
 * 화면 표의 숫자 칸을 코드가 센다. 화면 평균을 모델이 셈하다 틀리거나, 규칙 문장을 답으로 옮겼다
 * (기준선 10회차 context-screen-average). 칸 값이 숫자인 항목만 세고 빈 칸·글자 칸은 따로 센다.
 * @returns {{ field: string, count: number, blank: number, sum: number, mean: number, min: number, max: number }[]}
 */
/** 칸 값에서 쉼표·빈칸과 「점」 단위를 뗀 글자(정규식 대신, #870). */
const bareNumber = (raw) => {
  const bare = String(raw ?? "").replace(/[,\s]/g, "");
  return bare.endsWith("점") ? bare.slice(0, -1) : bare;
};

export const screenNumbers = (items = []) => {
  const fields = new Map();
  for (const item of items) {
    for (const [key, raw] of Object.entries(item?.fields || {})) {
      const value = bareNumber(raw);
      const row = fields.get(key) || { field: key, values: [], blank: 0, other: 0 };
      if (!value || value === "-") row.blank += 1;
      else if (NUMBER_RE.test(value)) row.values.push(Number(value));
      else row.other += 1;
      fields.set(key, row);
    }
  }
  return [...fields.values()]
    .filter((row) => row.values.length >= 2 && row.other === 0)
    .map(({ field, values, blank }) => {
      const sum = values.reduce((a, b) => a + b, 0);
      return { field, count: values.length, blank, sum: round(sum), mean: round(sum / values.length), min: Math.min(...values), max: Math.max(...values) };
    });
};

const GROUP_MAX_VALUES = 6;
const GROUP_NAMES_MAX_ITEMS = 40;

/**
 * 고르는 값 칸(출석·학년·제출처럼 같은 값이 되풀이되는 칸)의 값마다 항목 수와 이름. 코드가 센다.
 * 화면 데이터를 턴 앞에 실은 뒤 모델이 「결석 학생」「1학년 수」를 표에서 다시 세다 틀렸다(기준선 r10 sv-attendance·ct-screen-filter-count).
 * 값이 되풀이되지 않는 칸(이름·사유·점수처럼 거의 다른 값)은 빼고, 항목이 많으면 이름 없이 수만 적는다.
 * @returns {{ field: string, blank: number, groups: { value: string, count: number, names: string[] }[] }[]}
 */
export const screenGroups = (items = []) => {
  const fields = new Map();
  for (const item of items) {
    const name = String(item?.title ?? "").trim();
    for (const [key, raw] of Object.entries(item?.fields || {})) {
      const value = String(raw ?? "").trim();
      const row = fields.get(key) || { field: key, blank: 0, values: new Map() };
      if (!value || value === "-") row.blank += 1;
      else {
        const group = row.values.get(value) || { value, count: 0, names: [] };
        group.count += 1;
        if (name) group.names.push(name);
        row.values.set(value, group);
      }
      fields.set(key, row);
    }
  }
  const withNames = items.length <= GROUP_NAMES_MAX_ITEMS;
  return [...fields.values()]
    .map((row) => ({ field: row.field, blank: row.blank, groups: [...row.values.values()] }))
    .filter((row) => row.groups.length >= 2 && row.groups.length <= GROUP_MAX_VALUES && row.groups.some((group) => group.count >= 2))
    .map((row) => ({ ...row, groups: row.groups.map((group) => ({ ...group, names: withNames ? group.names : [] })) }));
};

/** 이름 옆에 붙이는 숫자 칸 수의 상한. 넘으면 이름만 둔다(줄이 길어져 다시 읽기 어려움). */
const GROUP_NUMBER_FIELDS_MAX = 2;

/**
 * screenGroups를 모델용 줄로. 숫자 칸(점수처럼)이 있으면 무리 안 이름마다 그 값을 붙인다.
 * 「1학년 중 8점 이상」을 모델이 표 전체에서 다시 세다 2학년 도별(8점)을 넣어 3명으로 두 번 틀렸다(기준선 r11, #1658 뒤):
 * 같은 무리의 값을 한 줄에 모아 두면 겹친 조건을 무리 안에서만 본다.
 */
export const screenGroupLines = (items = []) => {
  const numeric = screenNumbers(items).map((n) => n.field);
  const byName = new Map(items.map((item) => [String(item?.title ?? "").trim(), item]));
  const label = (field, name) => {
    const extra = numeric.length <= GROUP_NUMBER_FIELDS_MAX ? numeric.filter((key) => key !== field) : [];
    const fields = byName.get(name)?.fields || {};
    const parts = extra.map((key) => `${key} ${String(fields[key] ?? "").trim() || "빈 칸"}`);
    return parts.length ? `${name} ${parts.join(" ")}` : name;
  };
  // 무리 안 이름은 첫 숫자 칸의 큰 값부터(빈 칸은 끝): 「8점 이상」이 앞에서부터 끊어 세는 일이 된다.
  // r11 #1664 뒤에도 이름 둘을 적고 「3명」이라 답한 적이 있어(모델 셈), 경계를 줄 순서로 보이게 한다.
  const scoreOf = (field, name) => {
    const key = numeric.find((k) => k !== field);
    const value = bareNumber(byName.get(name)?.fields?.[key]);
    return key && NUMBER_RE.test(value) ? Number(value) : -Infinity;
  };
  const ordered = (field, names) => [...names].sort((a, b) => scoreOf(field, b) - scoreOf(field, a));
  return screenGroups(items).map(
    (row) =>
      `- ${row.field}: ${row.groups.map((g) => `${g.value} ${g.count}개${g.names.length ? `(${ordered(row.field, g.names).map((name) => label(row.field, name)).join(", ")})` : ""}`).join(" · ")}${row.blank ? ` · 빈 칸 ${row.blank}개` : ""}`
  );
};
