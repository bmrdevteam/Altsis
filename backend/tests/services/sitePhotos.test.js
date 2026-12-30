/** 홈페이지 초안의 사진 찾기(site-draft의 sitePictures): 자리, 이름 거르기, 출처, 끈 학교. 밖으로 요청하지 않는다. */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { pickPictures } from "../../src/services/pictures/pick.js";
import { SITE_LIMITS } from "../../src/services/aiDrafts/skills/site/contract.js";
import { executeSiteDraftSkill } from "../../src/services/aiDrafts/skills/site/index.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const HERO = { kind: "hero", kicker: "숲", title: "숲을 걷는 날", text: "누구든 오세요.", find: "숲" };
const STORY = { kind: "story", kicker: "숲", title: "숲에서", text: ["걸었습니다."], photo: "숲길", find: "김하늘 숲" };
const GALLERY = { kind: "gallery", kicker: "해 볼 것", title: "손으로", items: [{ title: "숟가락 깎기", text: "30분", find: "나무 숟가락" }, { title: "지난해 모습", text: "즐거웠어요" }, { title: "없는 것", text: "", find: "은하 우산" }] };
const VIEW = { look: "riso", name: "숲", menu: [], foot: "", sections: [{ kind: "hero", lines: ["숲"] }, { kind: "story", lines: ["숲에서"] }] };
const answer = (extra) => JSON.stringify({ title: "숲", look: "forest", name: "숲", menu: [], blocks: [HERO, STORY, GALLERY], foot: "", check: [], say: "", ...extra });
const hit = (id, tags) => ({ id, width: 1280, height: 853, user: "kim", page: null, tags });
const HITS = { 숲: [hit("11", "숲, 나무")], "나무 숟가락": [hit("22", "숟가락, 나무, 부엌")] };
/** 진짜 고르기에 밖의 찾기만 바꿔 끼운다 */
const search = jest.fn();
const ON = { picturesEnabled: () => true, schoolNames: async () => new Set(["김하늘"]), pickPictures: (pages, options) => pickPictures(pages, options, search) };
const run = (context = {}, deps = {}, message = "숲 걷기 홈페이지") =>
  executeSiteDraftSkill(
    { academyId: "test", user: { _id: "u1" }, academy: academy(), season: null, school: null, context: { siteOpen: true, ...context }, message },
    { timeZone: async () => "Asia/Seoul", ...ON, ...deps }
  );
const written = (site) => JSON.stringify(site);

beforeEach(() => { fakeProvider.reset(); search.mockReset().mockImplementation(async (words) => HITS[words] ?? []); });

test("사진 자리에만 찾은 그림의 번호와 출처를 싣고, 찾지 못한 자리는 사진 자리로 남는다", async () => {
  fakeProvider.reply(answer());
  const { draft } = await run();
  expect(fakeProvider.userText(0)).toContain("## 사진 찾기");
  const [hero, story, gallery] = draft.site.blocks;
  expect(hero).not.toHaveProperty("find");
  expect(story).toMatchObject({ photo: "숲길", find: "김하늘 숲", picture: "11" });
  expect(gallery.items).toEqual([{ title: "숟가락 깎기", text: "30분", find: "나무 숟가락", picture: "22" }, { title: "지난해 모습", text: "즐거웠어요" }, { title: "없는 것", text: "" }]);
  expect(draft.pictures).toEqual([{ id: "11", by: "kim", page: null }, { id: "22", by: "kim", page: null }]);
});

test("학교 사람의 이름은 밖의 찾기로 나가지 않고, 이름을 읽지 못하면 찾지 않는다", async () => {
  fakeProvider.reply(answer());
  await run();
  expect(search.mock.calls.length).toBeGreaterThan(0);
  search.mock.calls.forEach(([words]) => expect(words).not.toContain("김하늘"));
  search.mockClear();
  fakeProvider.reply(answer());
  const { draft } = await run({}, { schoolNames: async () => { throw new Error("db"); } });
  expect(search).not.toHaveBeenCalled();
  expect(written(draft)).not.toMatch(/find|picture/);
});

test.each([["끈 카드", { sitePictures: false }, {}], ["키가 없는 학교", {}, { picturesEnabled: () => false }]])("%s: 묻지도 찾지도 않고, 적어 낸 낱말은 버린다", async (_, context, deps) => {
  fakeProvider.reply(answer());
  const { draft } = await run(context, deps);
  expect(fakeProvider.userText(0)).not.toMatch(/사진 찾기|"find"/);
  expect(search).not.toHaveBeenCalled();
  expect(written(draft)).not.toMatch(/find|picture/);
  expect(draft.site.blocks[1]).toEqual({ kind: "story", kicker: "숲", title: "숲에서", text: ["걸었습니다."], photo: "숲길" });
});

test("모델이 적은 그림 번호와 주소는 읽지 않는다", async () => {
  const items = [{ title: "가", text: "", picture: "999", src: "https://evil.example/a.jpg", url: "https://evil.example/b.jpg" }];
  fakeProvider.reply(answer({ blocks: [HERO, { ...STORY, find: "", picture: "999" }, { ...GALLERY, items }] }));
  const { draft } = await run();
  expect(written(draft)).not.toMatch(/999|evil/);
});

test("한 초안에 찾는 그림의 수에 끝이 있다", async () => {
  const items = Array.from({ length: 9 }, (_, n) => ({ title: `것 ${n}`, text: "", find: `낱말${n}` }));
  const pick = jest.fn(async (pages) => pages.map(({ find }, n) => (find ? hit(String(n + 1), find) : null)));
  fakeProvider.reply(answer({ blocks: [HERO, STORY, { ...GALLERY, items }] }));
  const { draft } = await run({}, { pickPictures: pick });
  expect(draft.pictures).toHaveLength(SITE_LIMITS.pictures);
  expect(pick.mock.calls[0][0].filter(({ find }) => find)).toHaveLength(SITE_LIMITS.pictures);
});

test("열린 홈페이지에 넣는 구역에도 찾아 넣고, 있던 사진은 말할 때만 바꾸게 한다", async () => {
  fakeProvider.reply(JSON.stringify({ look: "", edits: [{ op: "insert", after: 2, block: GALLERY }, { op: "text", n: 2, from: "숲에서", to: "숲길에서" }], check: [], say: "" }));
  const { draft } = await run({ siteView: VIEW }, {}, "해 볼 것을 넣어 줘");
  expect(fakeProvider.userText(0)).toContain("set의 find는 사진을 넣거나 바꿔 달라는 요청일 때만");
  expect(fakeProvider.userText(0)).not.toContain("사진은 지워지므로");
  expect(draft.ops[0].block.items.map(({ picture }) => picture)).toEqual(["22", undefined, undefined]);
  expect(draft.ops[1]).toEqual({ op: "text", n: 2, from: "숲에서", to: "숲길에서" });
  expect(draft.pictures).toHaveLength(1);
});
