/**
 * 홈페이지 초안(site-draft): 구역 읽기, 열린 홈페이지 고치기, 스타일 고르기, 지어낸 연락처와 수.
 */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { readSiteDraft } from "../../src/services/aiDrafts/skills/site/contract.js";
import { executeSiteDraftSkill } from "../../src/services/aiDrafts/skills/site/index.js";
import { readSiteView } from "../../src/services/aiDrafts/skills/site/view.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const HERO = { kind: "hero", kicker: "가을", title: "학교 축제\n함께해요", text: "누구든 오세요.", go: "시간표" };
const FACTS = { kind: "facts", kicker: "안내", title: "오시기 전에", rows: [["장소", "(선생님이 채움)"]] };
const VIEW = {
  look: "riso", name: "축제", menu: ["안내"], foot: "학생회",
  sections: [{ kind: "hero", lines: ["학교 축제", "누구든 오세요."] }, { kind: "facts", lines: ["장소", "강당"] }],
};
const answer = (extra) => JSON.stringify({ title: "축제", look: "riso", name: "축제", menu: [["안내", 2]], blocks: [HERO, FACTS], foot: "학생회", check: [], say: "", ...extra });
const edits = (ops, extra) => JSON.stringify({ look: "", edits: ops, check: [], say: "", ...extra });
const run = (context = {}, message = "학교 축제 홈페이지", deps = {}) =>
  executeSiteDraftSkill(
    { academyId: "test", user: { _id: "u1" }, academy: academy(), season: null, school: null, context: { siteOpen: true, ...context }, message },
    { timeZone: async () => "Asia/Seoul", ...deps }
  );

beforeEach(() => fakeProvider.reset());

describe("구역 읽기", () => {
  test("아는 구역의 아는 글만 남기고, 버린 구역이 있어도 메뉴가 제 구역을 가리킨다", () => {
    const { site, problems } = readSiteDraft({
      name: "축제", foot: "학생회", menu: [["뺀 곳", 2], ["안내", 3], ["없는 곳", 9]],
      blocks: [{ ...HERO, style: "color:red", html: "<b>" }, { kind: "cards", title: "빈 칸", items: [] }, FACTS, { kind: "script" }],
    });
    expect(site).toEqual({ name: "축제", foot: "학생회", menu: [["안내", 1]], blocks: [{ more: undefined, ...HERO }, FACTS].map(({ more: _more, ...block }) => block) });
    expect(problems).toHaveLength(2);
  });

  test("열린 홈페이지에 없는 번호와 없는 글, 가려진 값은 걸린다", () => {
    const view = readSiteView(VIEW);
    const { ops, problems } = readSiteDraft({
      edits: [
        { op: "text", n: 1, from: "누구든", to: "이웃도" },
        { op: "text", n: 1, from: "아무나", to: "이웃도" },
        { op: "remove", n: 3 },
        { op: "insert", after: 0, block: HERO, menu: "처음" },
        { op: "foot", text: "[연락처]" },
        { op: "move", n: 2, after: 0 },
      ],
    }, view);
    expect(ops.map(({ op }) => op)).toEqual(["text", "insert", "move"]);
    expect(problems).toHaveLength(3);
  });
});

test("요청에 맞는 스타일을 고르게 하고, 새 홈페이지를 초안으로 돌려준다", async () => {
  fakeProvider.reply(answer());
  const out = await run();
  expect(fakeProvider.userText()).toContain("- riso (포스터)");
  expect(out).toMatchObject({ skill: "site-draft", draft: { kind: "site", title: "축제", look: "riso", site: { menu: [["안내", 1]], blocks: [{ kind: "hero" }, { kind: "facts" }] }, skipped: [], numbers: [] } });
});

test("요일과 함께 적은 날짜가 다음 해면 그 해를 알려 준다. 올해면 말하지 않는다", async () => {
  fakeProvider.reply(answer());
  await run({}, "3월 12일 금요일 음악회 홈페이지", { now: new Date("2026-12-27T03:00:00Z") });
  expect(fakeProvider.userText()).toContain("2026-12-27\n요청에 해 없이 적힌 날짜의 해는 2027년 3월 12일(금)입니다");
  fakeProvider.reset();
  fakeProvider.reply(answer());
  await run({}, "3월 12일 금요일 음악회 홈페이지", { now: new Date("2027-03-01T03:00:00Z") });
  expect(fakeProvider.userText()).not.toContain("날짜의 해는");
});

test("선생님이 고른 스타일이 AI가 고른 것보다 먼저다. 모르는 스타일은 쓰지 않는다", async () => {
  fakeProvider.reply(answer());
  expect((await run({ siteLook: "ink" })).draft.look).toBe("ink");
  fakeProvider.reply(answer({ look: "neon" }));
  expect((await run()).draft.look).toBe("indigo");
});

test("열린 홈페이지는 할 일만 받고, 스타일은 달라질 때만 보낸다", async () => {
  fakeProvider.reply(edits([{ op: "text", n: 2, from: "강당", to: "운동장" }]));
  const out = await run({ siteView: VIEW }, "장소를 운동장으로");
  expect(fakeProvider.userText()).toContain("### 2번 facts\n장소\n강당");
  expect(out.draft).toMatchObject({ look: "", ops: [{ op: "text", n: 2, from: "강당", to: "운동장" }] });
  fakeProvider.reply(edits([], { look: "chalk" }));
  expect((await run({ siteView: VIEW }, "칠판 느낌으로")).draft).toMatchObject({ look: "chalk", ops: [] });
});

test("걸리면 한 번 다시 받고, 또 걸린 것은 빼고 알린다", async () => {
  const wrong = edits([{ op: "remove", n: 9 }, { op: "remove", n: 2 }]);
  fakeProvider.reply(wrong);
  fakeProvider.reply(wrong);
  const out = await run({ siteView: VIEW }, "안내를 빼 줘");
  expect(fakeProvider.calls).toHaveLength(2);
  expect(out.draft).toMatchObject({ ops: [{ op: "remove", n: 2 }], skipped: [expect.stringContaining("remove")] });
});

test("받은 연락처는 두고, 지어낸 연락처는 가리고 없는 수는 알린다", async () => {
  const rows = [["문의", "010-1234-5678"], ["담당", "010-9999-0000"], ["정원", "120명"]];
  fakeProvider.reply(answer({ blocks: [HERO, { ...FACTS, rows }] }));
  const { draft } = await run({}, "학교 축제 홈페이지. 문의 010-1234-5678");
  expect(draft.site.blocks[1].rows).toEqual([["문의", "010-1234-5678"], ["담당", "[연락처]"], ["정원", "120명"]]);
  expect(draft.numbers).toContain("120");
});

test("만들 수 없는 것과 물음에는 말로 답한다", async () => {
  fakeProvider.reply(JSON.stringify({ blocks: [], say: "웹앱은 견본에서 골라 주세요." }));
  expect(await run({}, "타이머 웹앱")).toMatchObject({ draft: null, text: "웹앱은 견본에서 골라 주세요." });
});

test("아무것도 적지 않았거나 읽을 수 없는 답이면 만들지 않는다", async () => {
  await expect(run({}, "")).rejects.toMatchObject({ code: "AI_NEEDS_INPUT" });
  fakeProvider.reply("만들었어요!");
  fakeProvider.reply("만들었어요!"); // 한 번 더 받아도 같으면
  await expect(run()).rejects.toMatchObject({ code: "AI_EMPTY_RESPONSE" });
});

test("종류만 말하면 무엇에 관한 것인지 먼저 묻는다", async () => {
  fakeProvider.reply("<<<ASK>>>\n- 무엇을 알리는 홈페이지인지\n<<<END_ASK>>>");
  expect(await run({ askFirst: true }, "홈페이지 하나 만들어 줘")).toMatchObject({ skill: "site-draft", draft: null, ask: { allowText: true } });
});

test("늘 보이는 이름과 바닥글에는 채울 자리를 남기지 않고, 옮겨 적은 시각은 없는 수로 알리지 않는다", async () => {
  const rows = [["시간", "13:00~17:00"], ["정원", "130명"]];
  fakeProvider.reply(answer({ title: "학교 축제", name: "(선생님이 채움) 학교", foot: "문의 (선생님이 채움)", blocks: [HERO, { ...FACTS, rows }] }));
  const { draft } = await run({}, "학교 축제 홈페이지. 오후 1시부터 5시까지");
  expect(draft.site).toMatchObject({ name: "학교 축제", foot: "" });
  expect(draft.numbers).toEqual(["130"]);
});
