/**
 * 설정 카드의 「바탕」: 초안 스킬이 쓰기 전에 스스로 읽는 자료. 이름의 영어는 core/panelWords.js의 setupWord에 있다. No domain imports.
 *
 * 카드는 켜 둔 것의 id를 context.basis로 보낸다. 카드를 거치지 않은 요청(에이전트, 옛 화면)에는 basis가 없고, 그때는 before의 것만 읽는다.
 * 그래야 카드가 없는 길의 결과가 전과 같다.
 */
const kind = (id, name) => Object.freeze({ id, name });

export const BASIS_KINDS = Object.freeze({
  plan: kind("plan", "수업 계획"),
  past: kind("past", "최근 활동"),
  roster: kind("roster", "학생 명단"),
  posts: kind("posts", "보드 글"),
  calendar: kind("calendar", "학기 일정"),
  results: kind("results", "활동 결과"),
});

/** on: 카드에서 처음 켜 둘 것, off: 꺼 둘 것, before: 카드를 거치지 않은 요청이 읽는 것 */
const row = (on, { off = [], before = [] } = {}) => Object.freeze({ on, off, before });
const SKILLS = Object.freeze({
  "document-draft": row(["plan", "past"], { before: ["plan", "past"] }),
  "activity-draft": row(["plan", "past"], { before: ["plan", "past"] }),
  "deck-draft": row(["plan"], { off: ["past"] }),
  "sheet-draft": row(["roster"]),
  "site-draft": row(["posts"]),
  "syllabus-draft": row(["calendar"]),
  "evaluation-draft": row(["results"], { before: ["results"] }),
});

/** 이 스킬이 읽을 수 있는 것: [{ id, name, on }] */
export const basisOf = (skill) => {
  const { on = [], off = [] } = SKILLS[skill] || {};
  return [...on.map((id) => ({ ...BASIS_KINDS[id], on: true })), ...off.map((id) => ({ ...BASIS_KINDS[id], on: false }))];
};

/** 이번 요청에서 읽을 것의 id. 카드가 보낸 값은 이 스킬이 읽을 수 있는 것만 받는다. */
export const wantedBasis = (skill, basis) =>
  Array.isArray(basis) ? basisOf(skill).map(({ id }) => id).filter((id) => basis.includes(id)) : [...(SKILLS[skill]?.before || [])];

export const BASIS_NAMES = Object.freeze(Object.values(BASIS_KINDS).map(({ name }) => name));
