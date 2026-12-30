/** 고른 형태의 짜임 견본: 형태마다 한 편이 있고, 그 스킬이 아는 짜임·열·구역만 쓰고, 고르지 않으면 지시문이 그대로다. */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { DRAFT_SHAPES } from "../../src/alter/core/draftShapes.js";
import { shapeNote } from "../../src/alter/core/shapeExemplars.js";
import { sourceDraftTurn } from "../../src/alter/skills/sourceDrafts.js";
import { DECK_LAYOUTS, DECK_LIMITS } from "../../src/services/aiDrafts/skills/deck/contract.js";
import { executeDeckDraftSkill } from "../../src/services/aiDrafts/skills/deck/index.js";
import { executeSheetDraftSkill } from "../../src/services/aiDrafts/skills/sheet/index.js";
import { readSheetPages } from "../../src/services/aiDrafts/skills/sheet/pages.js";
import { SITE_KINDS, SITE_LIMITS } from "../../src/services/aiDrafts/skills/site/contract.js";
import { executeSiteDraftSkill } from "../../src/services/aiDrafts/skills/site/index.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../src/data/exemplars/shapes");
const KINDS = ["deck", "sheet", "site"];
const read = (kind, id) => JSON.parse(fs.readFileSync(path.join(DIR, kind, `${id}.json`), "utf8"));
const all = (kind) => DRAFT_SHAPES[kind].map((shape) => [shape.id, { ...shape, one: read(kind, shape.id) }]);
/** 지시문은 많아야 이만큼 길어진다 */
const NOTE_MAX = 1500;

describe.each(KINDS)("%s", (kind) => {
  test("고를 수 있는 형태마다 견본이 한 편 있고, 남는 견본은 없다", () => {
    expect(fs.readdirSync(path.join(DIR, kind)).sort()).toEqual(DRAFT_SHAPES[kind].map(({ id }) => `${id}.json`).sort());
  });

  test.each(all(kind))("%s: 이름과 좋은 까닭이 있고 길지 않다", (id, { name, one }) => {
    expect(one).toMatchObject({ id, name });
    expect(one.why.length).toBeGreaterThanOrEqual(3);
    expect(one.why.length).toBeLessThanOrEqual(5);
    const note = shapeNote(kind, id);
    expect(note).toContain(`## 고른 형태: ${name}`);
    expect(note.length).toBeLessThanOrEqual(NOTE_MAX);
  });

  test("고르지 않았거나 모르는 형태면 아무것도 싣지 않는다", () => {
    ["", undefined, null, "neon", "__proto__", "constructor", { id: "x" }].forEach((id) => expect(shapeNote(kind, id)).toBe(""));
  });
});

const repeats = (names, times) => names.some((_, at) => at + times <= names.length && new Set(names.slice(at, at + times)).size === 1);

test.each(all("deck"))("발표 %s: 아는 짜임으로 표지에서 마무리까지, 같은 짜임을 세 번 잇지 않는다", (_, { one }) => {
  const layouts = one.pages.map(({ layout }) => layout);
  layouts.forEach((layout) => expect(DECK_LAYOUTS).toContain(layout));
  expect([layouts[0], layouts.at(-1)]).toEqual(["cover", "end"]);
  expect(repeats(layouts, 3)).toBe(false);
  expect(layouts.length).toBeLessThanOrEqual(DECK_LIMITS.defaultPages);
  one.pages.forEach(({ holds }) => expect(holds).toBeTruthy());
});

test.each(all("site"))("홈페이지 %s: 아는 구역으로 첫머리부터, 같은 구역을 잇달아 두지 않는다", (_, { one }) => {
  const kinds = one.blocks.map(({ kind }) => kind);
  kinds.forEach((kind) => expect(Object.keys(SITE_KINDS)).toContain(kind));
  expect(kinds.filter((kind) => kind === "hero")).toEqual(["hero"]);
  expect(kinds[0]).toBe("hero");
  expect(repeats(kinds, 2)).toBe(false);
  expect(kinds.length).toBeLessThanOrEqual(SITE_LIMITS.blocks);
});

test.each(all("sheet"))("시트 %s: 그대로 내도 걸리는 것 없이 시트가 된다", (_, { one }) => {
  const { ops, problems } = readSheetPages({ title: "표", look: "ink", pages: one.pages }, { place: "here", names: [] });
  expect(problems).toEqual([]);
  const pages = ops.flatMap(({ page }) => page ?? []);
  expect(pages).toHaveLength(one.pages.length);
  pages.forEach((page, at) => {
    const asked = one.pages[at];
    expect(page.columns).toEqual(asked.columns.map(({ label, kind }) => ({ label, kind })));
    asked.columns.forEach(({ formula, total }, c) => {
      expect(String(page.rows[0][c]).startsWith("=")).toBe(Boolean(formula));
      if (total) expect(page.total[c]).toBeTruthy();
    });
    expect(page.figures ?? []).toHaveLength(asked.figures?.length ?? 0);
    (page.figures ?? []).forEach(({ value }) => expect(value).toMatch(/^=/));
  });
});

const RUNS = {
  deck: { run: executeDeckDraftSkill, screen: { deckLook: "auto" }, deps: { picturesEnabled: () => false }, answer: { title: "빛", look: "ink", pages: [{ layout: "cover", title: "빛" }] }, open: { deckView: { key: "k", page: 0, look: null, pages: [{ id: "p1", items: [] }] } } },
  sheet: { run: executeSheetDraftSkill, screen: { sheetLook: "auto" }, deps: { people: async () => [] }, answer: { title: "표", look: "ink", pages: [{ name: "표", title: "표", columns: [{ label: "이름" }], rows: [["가"]] }] }, open: { sheetView: { active: "표", sheets: [{ name: "표", range: "A1" }], rows: [{ n: 1, cells: ["이름"] }] } } },
  site: { run: executeSiteDraftSkill, screen: { siteOpen: true }, deps: { picturesEnabled: () => false }, answer: { title: "글", look: "ink", name: "글", blocks: [{ kind: "hero", title: "글" }] }, open: { siteView: { look: "ink", sections: [{ kind: "hero", lines: ["글"] }] } } },
};
/** 모델에 간 지시문. 답을 쓰지 못한 턴(고칠 것이 없는 답)이어도 지시문은 본다. */
const promptOf = async (kind, context = {}, message = "물의 순환") => {
  const { run, screen, deps, answer } = RUNS[kind];
  fakeProvider.reset();
  [1, 2, 3].forEach(() => fakeProvider.reply(JSON.stringify({ ...answer, say: "네" })));
  await run({ academyId: "test", user: { _id: "u1", userId: "teacher01" }, academy: academy(), season: null, school: null, context: { ...screen, ...context }, message }, { timeZone: async () => "Asia/Seoul", ...deps }).catch(() => null);
  return fakeProvider.userText(0);
};

describe.each(KINDS)("지시문: %s", (kind) => {
  const [{ id, name }] = DRAFT_SHAPES[kind];

  test("고르면 짜임만 더해지고, 고르지 않으면 한 글자도 달라지지 않는다", async () => {
    const plain = await promptOf(kind);
    expect(plain).not.toContain("고른 형태");
    expect(await promptOf(kind, { shape: "" })).toBe(plain);
    expect(await promptOf(kind, { shape: "neon" })).toBe(plain);
    const shaped = await promptOf(kind, { shape: id });
    expect(shaped).toContain(shapeNote(kind, id));
    expect(shaped.replace(shapeNote(kind, id), "")).toBe(plain);
  });

  test("열린 것을 고칠 때는 싣지 않는다", async () => {
    const { open } = RUNS[kind];
    expect(await promptOf(kind, { ...open, shape: id })).toBe(await promptOf(kind, open));
  });

  test("형태를 골라도 주제를 말한 것이 아니라 먼저 묻는다", async () => {
    const asks = await promptOf(kind, { shape: id }, "하나 만들어 줘");
    expect(asks).toContain("<<<ASK>>>");
    expect(asks).toContain(`고른 형태(「${name}」)는 만들 것의 종류이지 주제가 아닙니다`);
    expect(await promptOf(kind, {}, "하나 만들어 줘")).not.toContain("고른 형태");
  });
});

test("견본 스타일이 아닌 시트에는 열 이름으로 적은 수식을 바꿔 적으라는 말이 함께 간다", async () => {
  const prompt = await promptOf("sheet", { sheetLook: "plain", shape: "budget" });
  expect(prompt).toContain("## 고른 형태: 예산과 지출");
  expect(prompt).toContain("칸 주소로 바꿔 적으세요");
  expect(await promptOf("sheet", { sheetLook: "plain" })).not.toContain("칸 주소로 바꿔 적으세요");
});

test("이 대화의 앞 초안을 고치는 턴에는 고른 형태를 넘기지 않는다", () => {
  const site = { kind: "site", title: "축제", site: { blocks: [{ kind: "story", title: "숲", find: "숲 나무", picture: "77123" }] } };
  const page = (extra) => sourceDraftTurn({ skillId: "site-draft", basis: "talk" }, { shape: "festival", ...extra }).page;
  expect(page({}).shape).toBe("festival");
  const again = page({ priorSources: { site } });
  expect(again.shape).toBe("");
  // 그림은 번호가 아니라 찾은 낱말로 넘긴다
  expect(again.sourceText).toContain("숲 나무");
  expect(again.sourceText).not.toContain("77123");
});
