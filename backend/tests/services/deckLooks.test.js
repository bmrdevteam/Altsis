/** 견본 스타일로 만드는 발표(deck-draft의 deckLook): 스타일 고르기, 그림 자리, 갈아입히기. */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDeckDraftSkill } from "../../src/services/aiDrafts/skills/deck/index.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const PAGES = [
  { layout: "cover", title: "광합성", sub: "중학교 과학", kicker: "과학", foot: "12월 30일", picture: "leaf" },
  { layout: "ask", title: "잎은 왜 푸를까요?", sub: "짝과 이야기해요", picture: "leaf" },
  { layout: "end", title: "정리", items: [{ h: "빛", t: "양분을 만들어요" }], picture: "leaf" },
];
const VIEW = { key: "k", page: 1, look: null, wears: "ink", pages: [{ id: "p1", items: [{ id: "a", kind: "text", box: [96, 200, 600, 80], lines: ["광합성"] }] }] };
const answer = (extra) => JSON.stringify({ title: "광합성", look: "apricot", pages: PAGES, check: [], ...extra });
const run = (context = {}, message = "광합성 발표를 만들어 줘") =>
  executeDeckDraftSkill(
    { academyId: "test", user: { _id: "u1", userId: "teacher01" }, academy: academy(), season: null, school: null, context: { deckMode: "layout", deckLook: "auto", deckPictures: true, ...context }, message },
    { picturesEnabled: () => true, schoolNames: async () => new Set(), pickPictures: async (list) => list.map(({ find }) => (find ? { id: "11", width: 853, height: 1280, user: "kim", page: "https://pixabay.com/photos/11/" } : null)) }
  );

beforeEach(() => fakeProvider.reset());

test("색 대신 스타일 이름을 고르고, 표지의 짧은 말을 받고, 그림은 자리가 있는 쪽에만 넣는다", async () => {
  fakeProvider.reply(answer());
  const { draft } = await run();
  expect(fakeProvider.userText(0)).toContain("- apricot");
  expect(fakeProvider.userText(0)).not.toContain('"bg"');
  expect(draft.dress).toBe("apricot");
  expect(draft.pages[0]).toMatchObject({ kicker: "과학", foot: "12월 30일" });
  expect(draft.pages.map(({ picture }) => picture)).toEqual([undefined, "11", undefined]);
});

test("고른 스타일이 AI의 답보다 앞서고, 모르는 이름이면 첫 스타일이다", async () => {
  fakeProvider.reply(answer());
  expect((await run({ deckLook: "grid" })).draft.dress).toBe("grid");
  fakeProvider.reply(answer({ look: "neon" }));
  expect((await run()).draft.dress).toBe("indigo");
});

test.each([["plain", "layout"], ["auto", "free"]])("스타일 %s, 디자인 %s이면 AI가 색을 정한다", async (deckLook, deckMode) => {
  fakeProvider.reply(answer({ look: {} }));
  const { draft } = await run({ deckLook, deckMode });
  expect(fakeProvider.userText(0)).toContain('"bg"');
  expect(draft.dress).toBeUndefined();
});

test("스타일을 입은 발표에 쪽을 끼우면 그 스타일로, 바꾸라는 말이면 할 일이 없어도 갈아입힌다", async () => {
  fakeProvider.reply(answer({ pages: undefined, look: "", ops: [{ op: "insert", after: 1, pages: [PAGES[1]] }] }));
  const added = await run({ deckView: VIEW }, "질문 쪽을 넣어 줘");
  expect(fakeProvider.userText(0)).toContain("ink (먹) 스타일입니다");
  expect(added.draft).toMatchObject({ dress: "ink", edits: { key: "k" } });
  expect(added.draft.pages).toHaveLength(1);
  fakeProvider.reply(answer({ pages: undefined, look: "dancheong", ops: [], say: "바꿉니다" }));
  const { draft } = await run({ deckView: VIEW }, "단청으로 바꿔 줘");
  expect(draft).toMatchObject({ dress: "dancheong", restyle: true, edits: { ops: [] } });
});

test("우리 스타일이 아닌 발표는 색을 하던 대로 정한다", async () => {
  fakeProvider.reply(answer({ pages: undefined, look: {}, ops: [{ op: "insert", after: 1, pages: [PAGES[1]] }] }));
  const { draft } = await run({ deckView: { ...VIEW, wears: undefined } }, "질문 쪽을 넣어 줘");
  expect(draft.dress).toBeUndefined();
});

test("발표에만 있는 스타일도 고르고, 입은 발표를 알아보고, 다른 것으로 갈아입힌다", async () => {
  fakeProvider.reply(answer({ look: "night" }));
  expect((await run()).draft.dress).toBe("night");
  expect(fakeProvider.userText(0)).toContain("- night (밤하늘): ");
  fakeProvider.reply(answer());
  expect((await run({ deckLook: "chalk" })).draft.dress).toBe("chalk");
  fakeProvider.reply(answer({ pages: undefined, look: "press", ops: [], say: "바꿉니다" }));
  const { draft } = await run({ deckView: { ...VIEW, wears: "scrap" } }, "신문으로 바꿔 줘");
  expect(draft).toMatchObject({ dress: "press", restyle: true });
});
