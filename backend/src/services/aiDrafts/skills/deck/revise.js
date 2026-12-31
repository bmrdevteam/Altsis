/**
 * 이 대화에서 만든 발표 초안을 고친다. 모델은 바꿀 쪽만 적고, 적지 않은 쪽은 글자와 그림까지 그대로 남는다.
 * 요청이 다른 발표를 새로 만들라는 말이면 모델이 새 발표를 통째로 쓴다(contract.js readDeck).
 */
import { DECK_LAYOUTS, DECK_LIMITS, pageTexts, readChecks, readPages, text } from "./contract.js";

const list = (value) => (Array.isArray(value) ? value : []);

/** 앞 초안. 쪽이 없거나 모르는 짜임이면 null */
export const readPrior = (raw) => {
  const pages = list(raw?.pages);
  if (raw?.kind !== "deck" || !pages.length || !pages.every((page) => page?.title && DECK_LAYOUTS.includes(page.layout))) return null;
  return { title: text(raw.title, DECK_LIMITS.title), look: raw.look, dress: raw.dress || "", mode: raw.mode, pages, pictures: list(raw.pictures) };
};

/** 모델에 보이는 쪽: 그림 번호와 디자인은 빼고, 그림은 찾은 낱말로 적는다. */
const shownPage = ({ picture, find, spec: _spec, ...page }, at) => ({ n: at + 1, ...page, ...(picture && find && { picture: find }) });
export const priorWords = (prior) => prior.pages.flatMap((page) => [...pageTexts(page), page.notes || ""]).join("\n");

export const reviseText = (prior) => `

## 앞에서 만든 발표 (「${prior.title}」, ${prior.pages.length}쪽)
${prior.pages.map((page, at) => JSON.stringify(shownPage(page, at))).join("\n")}

요청이 이 발표를 고치거나 더하거나 줄이는 말이면 위의 출력 꼴 대신 아래 꼴로 바꿀 곳만 적으세요. 적지 않은 쪽은 프로그램이 그대로 둡니다. 주제가 다른 발표를 새로 만들라는 말일 때만 위의 꼴로 새로 쓰세요.
- set: 고칠 쪽. n은 위의 쪽 번호이고 page는 고친 뒤의 쪽 전체입니다. 바꾸지 않는 칸은 글자까지 그대로 옮기세요.
- add: 새 쪽. after 쪽 뒤에 넣습니다(맨 앞은 0). remove: 뺄 쪽 번호. 쪽 수를 줄이라는 말이면 덜 중요한 쪽을 빼거나 두 쪽을 set으로 합치고, 말한 쪽 수를 꼭 맞추세요.
- 값이 바뀌면 그 값과 그 값으로 셈한 수가 나오는 쪽을 모두 찾아 set에 넣고, 셈을 다시 하세요. 말하지 않은 쪽과 글은 다듬지 마세요.
- 아직 없는 결과나 값을 넣을 쪽을 부탁하면 그 쪽을 만들고 값은 「(선생님이 채움)」으로 두세요. 값을 지어내지 마세요.
- title과 look은 바꿔 달라고 했을 때만 적고, 아니면 ""로 두세요.
- 맨 먼저 hits에 바뀌는 값마다 「앞 값 → 새 값: 나오는 쪽」을 적으세요. 쪽 제목·표·그래프·발표자 노트까지 모든 쪽을 훑고, 셈이 달라지는 쪽도 적습니다. hits에 적은 쪽은 모두 set에 있어야 합니다.
{"hits":["앞 값 → 새 값: 2쪽 제목, 4쪽 표"],"title":"","look":"","set":[{"n":3,"page":{"layout":"…","title":"…"}}],"add":[{"after":4,"page":{"layout":"…","title":"…"}}],"remove":[],"check":["…"]}`;

/** 모델이 고치는 꼴로 답했는가 */
export const isRevision = (raw) => Boolean(raw) && !list(raw.pages).length && ["set", "add", "remove"].some((key) => list(raw[key]).length || (key === "set" && (raw.title || raw.look)));

/** 고친 쪽에 앞 그림을 이어 준다. 다른 그림 낱말을 적었으면 새로 찾는다. */
const withPicture = (page, old, prior) => {
  if (!old?.picture || (page.find && page.find !== old.find)) return page;
  const by = prior.pictures.find(({ id }) => id === old.picture);
  return { ...page, find: old.find, kept: { id: old.picture, ...(by && { user: by.by, page: by.page }) } };
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const bare = ({ find: _find, kept: _kept, picture: _picture, spec: _spec, design: _design, ...page }) => page;

/**
 * 고친 답 → 발표 초안(contract.js readDeck과 같은 꼴)과 바뀐 자리. 번호는 앞 초안의 쪽 번호로 읽는다.
 * @returns {null | { title, look, dress, style, pages, checks, changed: number[], added: number[], removed: number[] }} changed·added는 고친 뒤의 쪽 번호. 바뀐 것이 없으면 null
 */
export const readRevision = (raw, prior) => {
  const at = (value) => (Number.isInteger(Number(value)) ? Number(value) : -1);
  const set = new Map(list(raw?.set).map(({ n, page } = {}) => [at(n), readPages([page])]));
  const added = list(raw?.add).map(({ after, page } = {}) => ({ after: Math.min(Math.max(at(after), 0), prior.pages.length), pages: readPages([page]) }));
  const gone = new Set(list(raw?.remove).map(at).filter((n) => n >= 1 && n <= prior.pages.length && !set.get(n)?.length));
  const pages = [];
  const [changedAt, addedAt] = [[], []];
  const put = (page, where) => where.push(pages.push(page));
  const insert = (after) => added.filter((one) => one.after === after).forEach((one) => one.pages.forEach((page) => put(page, addedAt)));
  insert(0);
  prior.pages.forEach((old, index) => {
    const n = index + 1;
    const next = set.get(n) ?? [];
    if (!gone.has(n)) {
      if (!next.length || (next.length === 1 && same(bare(next[0]), bare(old)) && (!next[0].find || next[0].find === old.find))) pages.push(withPicture(old, old, prior));
      else next.forEach((page, part) => put(part ? page : withPicture(page, old, prior), part ? addedAt : changedAt));
    }
    insert(n);
  });
  const title = text(raw?.title, DECK_LIMITS.title) || prior.title;
  const dress = typeof raw?.look === "string" ? raw.look : "";
  if (!pages.length || !(changedAt.length || addedAt.length || gone.size || title !== prior.title || dress)) return null;
  return {
    title, look: prior.look, dress: dress || prior.dress, style: "", pages: pages.slice(0, DECK_LIMITS.pages), checks: readChecks(raw?.check),
    changed: changedAt, added: addedAt, removed: [...gone],
  };
};

/**
 * 고칠 곳이 이미 부탁대로인 발표. 모델이 바꿀 쪽을 비워 답한 것을 오류로 넘겨, Alter가 두 번 부르고 「실패했습니다」로 끝냈다
 * (2026-12-28 chain ch-17c: 첫 초안이 메모의 잘못을 이미 바로잡은 여덟 쪽이었다). 앞 초안을 그대로 다시 낸다.
 * @returns {null | object} readRevision과 같은 꼴. 읽지 못한 쪽이 있거나 더하고 뺄 것이 있었으면 null
 */
export const readUntouched = (raw, prior) => {
  const keys = ["set", "add", "remove"];
  if (!raw || list(raw.pages).length || !keys.some((key) => Array.isArray(raw[key]))) return null;
  if (list(raw.add).length || list(raw.remove).length || list(raw.set).some(({ page } = {}) => !readPages([page]).length)) return null;
  return {
    title: prior.title, look: prior.look, dress: prior.dress, style: "", pages: prior.pages.map((page) => withPicture(page, page, prior)),
    checks: readChecks(raw.check), changed: [], added: [], removed: [],
  };
};

const pagesOf = (numbers) => `${[...numbers].sort((a, b) => a - b).join("·")}쪽`;
const untouchedText = ({ title, pages, checks }) =>
  [`「${title}」 발표(${pages.length}쪽)는 부탁한 내용이 이미 들어 있어 바꾼 쪽이 없습니다.`, ...list(checks)].join("\n");
/** 무엇이 바뀌었는지. 모델의 말이 아니라 실제로 달라진 쪽을 적는다. */
export const revisedText = ({ title, pages, changed, added, removed, checks }) =>
  !(changed.length || added.length || removed.length) ? untouchedText({ title, pages, checks }) : [
    `「${title}」 발표를 고쳤습니다(모두 ${pages.length}쪽).`,
    changed.length ? `고친 쪽: ${pagesOf(changed)}.` : "",
    added.length ? `새로 넣은 쪽: ${pagesOf(added)}.` : "",
    removed.length ? `뺀 쪽: 앞 발표의 ${pagesOf(removed)}.` : "",
    pages.length > changed.length + added.length ? "나머지 쪽은 그대로입니다." : "",
  ].filter(Boolean).join(" ");
