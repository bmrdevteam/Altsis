/**
 * 발표 고치기(deck-draft에 열린 발표가 있을 때): 읽은 번호 → 화면의 번호, 걸린 것 다시 받기, 가려진 글, 쓰던 그림.
 */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDeckDraftSkill } from "../../src/services/aiDrafts/skills/deck/index.js";
import { readEdits } from "../../src/services/aiDrafts/skills/deck/edits.js";
import { deckViewText, readDeckView } from "../../src/services/aiDrafts/skills/deck/view.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const LOOK = { bg: "#ffffff", ink: "#14241c", deep: "#173f2e", on: "#ffffff", soft: "#e7f0ea", accent: "#f0b429" };
const words = (id, lines, extra) => ({ id, kind: "text", box: [72, 60, 800, 90], lines, size: 26, color: "#14241c", ...extra });
const VIEW = {
  key: "연 번호", page: 1, look: LOOK,
  pages: [
    { id: "s1", bg: "#173f2e", items: [words("a", ["광합성"]), { id: "b", kind: "shape", box: [864, 0, 416, 720], fill: "#f0b429" }] },
    { id: "s2", items: [words("c", ["필요한 것"]), words("d", ["**빛** 해에서 와요", "**물** 문의 010-1234-5678"]), { id: "e", kind: "picture", box: [800, 0, 480, 720] }] },
    { id: "s3", items: [words("f", ["낮과 밤"]), { id: "g", kind: "table", box: [72, 168, 1136, 300], rows: [["때", "하는 일"], ["낮", "광합성"]] }] },
  ],
};
const run = (context = {}, message = "2쪽 글을 줄여 줘", deps = {}) =>
  executeDeckDraftSkill(
    { academyId: "test", user: { _id: "u1", userId: "teacher01" }, academy: academy(), season: null, school: null, context: { deckView: VIEW, ...context }, message },
    { picturesEnabled: () => true, schoolNames: async () => new Set(), pickPictures: async (wanted) => wanted.map(({ find }, at) => (find && find !== "없는 것" ? { id: `p${at}`, width: 900, height: 600, user: "찍은이", page: null } : null)), ...deps }
  );
const answer = (ops, extra = {}) => JSON.stringify({ title: "광합성", ops, check: [], say: "", ...extra });
const promptOf = (at = 0) => JSON.stringify(fakeProvider.calls[at]);
const NEW_PAGE = { layout: "list", title: "더 알아보기", items: [{ h: "기공" }, { h: "엽록체" }] };

beforeEach(() => fakeProvider.reset());

test("쪽과 요소의 번호를 화면이 아는 번호로 바꾸고, 전화번호가 든 줄은 원래 글로 돌려놓는다", async () => {
  fakeProvider.reply(answer([
    { op: "text", page: 2, at: 2, lines: ["**빛** 해에서", "**물** 문의 [연락처]"] },
    { op: "rows", page: 3, at: 2, rows: [["때", "하는 일"], ["낮", "광합성"], ["밤", "호흡"]] },
  ]));
  const out = await run();
  expect(fakeProvider.calls).toHaveLength(1);
  expect(promptOf()).not.toContain("010-1234-5678");
  expect(promptOf()).toContain("지금 보는 쪽은 2쪽");
  expect(out.text).toBe("발표를 고쳤습니다.");
  expect(out.draft).toMatchObject({ kind: "deck", pages: [], skipped: [], numbers: [], look: LOOK });
  expect(out.draft.edits).toEqual({
    key: "연 번호",
    ops: [
      { op: "text", page: "s2", item: "d", lines: ["**빛** 해에서", "**물** 문의 010-1234-5678"], n: 2 },
      { op: "rows", page: "s3", item: "g", rows: [["때", "하는 일"], ["낮", "광합성"], ["밤", "호흡"]], n: 3 },
    ],
  });
});

test("없는 것을 가리키면 까닭을 붙여 한 번 다시 받고, 또 걸린 것은 빼고 알린다", async () => {
  const good = { op: "style", page: 1, at: 1, size: 48 };
  fakeProvider.reply(answer([{ op: "text", page: 9, at: 1, lines: ["가"] }, { op: "text", page: 2, at: 3, lines: ["가"] }, good]));
  fakeProvider.reply(answer([{ op: "text", page: 9, at: 1, lines: ["가"] }, good]));
  const out = await run();
  expect(fakeProvider.calls).toHaveLength(2);
  expect(promptOf(1)).toContain("9쪽은 없습니다");
  expect(out.draft.edits.ops).toEqual([{ op: "style", page: "s1", item: "a", size: 48, n: 1 }]);
  expect(out.draft.skipped).toHaveLength(1);
});

test("새 쪽은 쓰던 색으로 만들고, 그 쪽의 그림을 다시 쓰거나 새로 찾는다", async () => {
  fakeProvider.reply(answer([
    { op: "redo", page: 2, pages: [{ ...NEW_PAGE, picture: 3 }] },
    { op: "insert", after: 0, pages: [{ ...NEW_PAGE, picture: "새싹 흙" }] },
    { op: "picture", page: 2, at: 3, find: "잎" },
    { op: "picture", page: 1, find: "없는 것", x: 80, y: 80, w: 200, h: 200 },
    { op: "move", page: 3, after: 0 },
  ]));
  const { draft } = await run();
  expect(draft.look).toEqual(LOOK);
  expect(draft.pages.map(({ picture }) => picture)).toEqual(["item:e", "p1"]);
  expect(draft.pages.some((page) => "kept" in page)).toBe(false);
  expect(draft.edits.ops).toEqual([
    { op: "redo", page: "s2", pages: [0], n: 2 },
    { op: "insert", after: null, pages: [1], n: 0 },
    { op: "picture", page: "s2", item: "e", picture: "p2", n: 2 },
    { op: "move", page: "s3", after: null, to: 0, n: 3 },
  ]);
  expect(draft.skipped).toEqual(["「없는 것」 그림을 찾지 못했습니다."]);
  expect(draft.pictures.map(({ id }) => id)).toEqual(["p1", "p2"]);
});

test("물음이면 발표를 건드리지 않고 답만 한다", async () => {
  fakeProvider.reply(answer([], { say: "모두 3쪽입니다." }));
  const out = await run({}, "몇 쪽이야?");
  expect(out).toMatchObject({ text: "모두 3쪽입니다.", draft: null });
});

test("열린 발표가 비어 있으면 처음부터 만든다", async () => {
  fakeProvider.reply(JSON.stringify({ title: "광합성", look: LOOK, pages: [{ layout: "cover", title: "광합성" }] }));
  const out = await run({ deckView: null }, "광합성 발표 만들어 줘");
  expect(out.draft.edits).toBeUndefined();
  expect(out.draft.pages).toHaveLength(1);
});

describe("readEdits", () => {
  const view = readDeckView(VIEW);
  const read = (ops, seen) => readEdits({ ops }, view, seen && { brief: new Set(), unread: new Set(), ...seen });

  test("page와 at에 여럿을 적을 수 있다", () => {
    expect(read([{ op: "background", page: "all", color: "#FFFFFF" }]).ops.map(({ page }) => page)).toEqual(["s1", "s2", "s3"]);
    expect(read([{ op: "remove", page: 2, at: [1, 3] }]).ops.map(({ item }) => item)).toEqual(["c", "e"]);
  });

  test("다 읽지 못한 글은 고쳐 쓰지 않는다", () => {
    const long = readDeckView({ ...VIEW, pages: [{ id: "s1", items: [words("a", ["가".repeat(900)])] }] });
    expect(readEdits({ ops: [{ op: "text", page: 1, at: 1, lines: ["짧게"] }] }, long).ops).toEqual([]);
    const { ops, problems, needs } = read([{ op: "text", page: 3, at: 1, lines: ["짧게"] }, { op: "delete", page: 3 }], { unread: new Set([2]) });
    expect(ops.map(({ op }) => op)).toEqual(["delete"]);
    expect(problems).toHaveLength(1);
    expect([...needs]).toEqual([2]);
  });

  test("글만 본 쪽은 글과 표, 글자, 그림을 고칠 수 있고, 자리와 도형은 자세히 본 뒤에 고친다", () => {
    const seen = { brief: new Set([0, 1, 2]) };
    const can = read([
      { op: "text", page: 2, at: 1, lines: ["꼭 필요한 것"] }, { op: "style", page: "all", at: 1, color: "#0000ff" },
      { op: "picture", page: 2, at: 3, find: "잎" }, { op: "background", page: 1, color: "#ffffff" },
    ], seen);
    expect([can.ops.length, can.needs.size, can.problems]).toEqual([6, 0, []]);
    const box = { x: 72, y: 60, w: 400, h: 90 };
    [{ op: "box", page: 1, at: 1, ...box }, { op: "style", page: 1, at: 2, fill: "#0000ff" }, { op: "picture", page: 1, find: "잎", ...box }, { op: "read", page: 1 }]
      .forEach((one) => expect([one.op, read([one], seen).ops, [...read([one], seen).needs]]).toEqual([one.op, [], [0]]));
  });

  test("가려진 값이 고친 줄에 남거나, 모든 쪽을 지우거나, 화면 밖이면 받지 않는다", () => {
    const { ops, problems } = read([
      { op: "text", page: 2, at: 2, lines: ["문의는 [연락처]로"] },
      { op: "delete", page: "all" },
      { op: "box", page: 1, at: 1, x: 1300, y: 0, w: 100, h: 100 },
      { op: "그리기", page: 1 },
    ]);
    expect(ops).toEqual([]);
    expect(problems).toHaveLength(4);
  });
});

describe("긴 발표", () => {
  const long = (count, size) => ({
    ...VIEW, page: 0,
    pages: Array.from({ length: count }, (_, at) => ({
      id: `s${at}`,
      items: [words("t", [`${at + 1}번째 제목`]), words("b", ["가나다".repeat(size)]), { id: "x", kind: "shape", box: [0, 0, 90, 90], fill: "#f0b429" }],
    })),
  });
  const seenIn = (raw, request, wanted) => deckViewText(readDeckView(raw), request, wanted);

  test("쪽 번호로 말하면 그 쪽과 보고 있는 쪽만 읽히고 나머지는 첫머리만 보인다", () => {
    const { text, brief, unread } = seenIn(long(16, 30), "3~5쪽 글을 줄여 줘");
    expect(brief.size).toBe(0);
    expect([0, 2, 3, 4].some((at) => unread.has(at))).toBe(false);
    expect(unread.size).toBe(12);
    expect(text).toContain("### 16쪽 (첫머리만) 16번째 제목");
    expect(seenIn(long(16, 30), "shorten slide 3").unread.size).toBe(14);
  });

  test("쪽 번호가 없으면 나머지 쪽의 글을 자리와 색 없이 보인다", () => {
    const { text, brief, unread } = seenIn(long(16, 30), "제목을 모두 40pt로 키워 줘");
    expect([brief.size, unread.size]).toEqual([15, 0]);
    expect(text).toContain('### 2쪽 (글만)\n1 글 26pt ["2번째 제목"]\n2 글 26pt ["가나다');
    expect(text.split("[0,0,90,90]")).toHaveLength(2);
  });

  test("짧은 발표나 한 번에 답을 받아야 할 때는 모두 자세히, 너무 길면 첫머리만 보인다", () => {
    expect(seenIn(VIEW, "2쪽 글을 줄여 줘")).toMatchObject({ brief: new Set(), unread: new Set() });
    expect(seenIn(long(16, 30), "3쪽", { whole: true })).toMatchObject({ brief: new Set(), unread: new Set() });
    const { text, unread } = seenIn(long(60, 190), "글을 다듬어 줘");
    expect(unread.size).toBeGreaterThan(10);
    expect(text.length).toBeLessThan(20000);
  });

  test("보지 못한 쪽을 고치려 하면 그 쪽을 자세히 붙여 다시 받는다", async () => {
    const context = { deckView: long(16, 30) };
    const paint = { op: "style", page: 9, at: 3, fill: "#0000ff" };
    fakeProvider.reply(answer([{ op: "read", page: 9 }]));
    fakeProvider.reply(answer([paint]));
    const out = await run(context, "3쪽과 같은 칸을 모두 파랗게");
    expect(fakeProvider.calls).toHaveLength(2);
    expect(promptOf(0)).toContain("### 9쪽 (첫머리만)");
    expect(promptOf(1)).not.toContain("### 9쪽 (첫머리만)");
    expect(out.draft.edits.ops).toEqual([{ op: "style", page: "s8", item: "x", fill: "#0000ff", n: 9 }]);
    expect(out.draft.skipped).toEqual([]);
  });

  test("다른 AI 앱에 맡길 때는 다시 물을 수 없으니 처음부터 모두 보인다", async () => {
    fakeProvider.reply(answer([{ op: "style", page: 9, at: 3, fill: "#0000ff" }]));
    await run({ deckView: long(16, 30), aiTaskHandoff: true }, "3쪽 글을 줄여 줘");
    expect(promptOf()).not.toContain("(첫머리만)");
    expect(promptOf()).not.toContain('"op":"read"');
  });
});

test("발표자 메모를 읽어 보이고, 쪽마다 적는다. 가려진 줄은 원래 글로 돌려놓는다", async () => {
  const deckView = { ...VIEW, pages: VIEW.pages.map((page, at) => (at === 1 ? { ...page, notes: "문의 010-1234-5678\n빛부터 묻는다" } : page)) };
  fakeProvider.reply(answer([
    { op: "notes", page: 1, lines: ["오늘은 광합성을 배웁니다."] },
    { op: "notes", page: 2, lines: ["문의 [연락처]", "빛이 왜 필요한지 묻는다"] },
    { op: "insert", after: 3, pages: [{ ...NEW_PAGE, notes: "기공을 그려 보인다." }] },
  ]));
  const out = await run({ deckView }, "슬라이드마다 발표자 메모 추가해주세요");
  expect(promptOf()).toContain("빛부터 묻는다");
  expect(promptOf()).not.toContain("010-1234-5678");
  expect(out.draft.skipped).toEqual([]);
  expect(out.draft.edits.ops.slice(0, 2)).toEqual([
    { op: "notes", page: "s1", lines: ["오늘은 광합성을 배웁니다."], n: 1 },
    { op: "notes", page: "s2", lines: ["문의 010-1234-5678", "빛이 왜 필요한지 묻는다"], n: 2 },
  ]);
  expect(out.draft.pages[0].notes).toBe("기공을 그려 보인다.");
});

test("다 읽지 못한 긴 메모는 고치지 않고, 있던 메모는 지울 수 있다", () => {
  const view = (notes) => readDeckView({ ...VIEW, pages: [{ ...VIEW.pages[0], notes }] });
  const read = (notes, lines) => readEdits({ ops: [{ op: "notes", page: 1, lines }] }, view(notes));
  expect(read("가".repeat(4000), ["나"])).toMatchObject({ ops: [], problems: [expect.stringContaining("다 읽지 못")] });
  expect(read("있던 메모", []).ops).toEqual([{ op: "notes", page: "s1", lines: [], n: 1 }]);
  expect(read("", []).problems).toHaveLength(1);
});
