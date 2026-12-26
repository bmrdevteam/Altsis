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
  const read = (ops, unread) => readEdits({ ops }, view, unread);

  test("page와 at에 여럿을 적을 수 있다", () => {
    expect(read([{ op: "background", page: "all", color: "#FFFFFF" }]).ops.map(({ page }) => page)).toEqual(["s1", "s2", "s3"]);
    expect(read([{ op: "remove", page: 2, at: [1, 3] }]).ops.map(({ item }) => item)).toEqual(["c", "e"]);
  });

  test("다 읽지 못한 글은 고쳐 쓰지 않는다", () => {
    const long = readDeckView({ ...VIEW, pages: [{ id: "s1", items: [words("a", ["가".repeat(900)])] }] });
    expect(readEdits({ ops: [{ op: "text", page: 1, at: 1, lines: ["짧게"] }] }, long).ops).toEqual([]);
    const { ops, problems } = read([{ op: "text", page: 3, at: 1, lines: ["짧게"] }, { op: "delete", page: 3 }], new Set([2]));
    expect(ops.map(({ op }) => op)).toEqual(["delete"]);
    expect(problems).toHaveLength(1);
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

test("긴 발표는 말한 쪽과 보고 있는 쪽부터 읽히고, 나머지는 첫머리만 보인다", () => {
  const pages = Array.from({ length: 40 }, (_, at) => ({ id: `s${at}`, items: [words("t", [`${at + 1}번째 제목`, ..."가나다".split("").map((char) => char.repeat(300))])] }));
  const view = readDeckView({ ...VIEW, page: 0, pages });
  const { text, unread } = deckViewText(view, "35쪽을 고쳐 줘");
  expect(unread.has(34) || unread.has(0)).toBe(false);
  expect(unread.size).toBeGreaterThan(10);
  expect(text).toContain("### 40쪽 (길어서 첫머리만) 40번째 제목");
  expect(text.length).toBeLessThan(20000);
});
