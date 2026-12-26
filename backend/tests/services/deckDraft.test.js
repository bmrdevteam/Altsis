/**
 * 발표 초안(deck-draft): 글 → 쪽, 「자유」의 쪽 디자인과 되돌리기, 그림, 다른 AI 앱에 맡기기.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDeckDraftSkill } from "../../src/services/aiDrafts/skills/deck/index.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const LOOK = { bg: "#ffffff", ink: "#14241c", deep: "#173f2e", on: "#ffffff", soft: "#e7f0ea", accent: "#f0b429" };
const PAGES = [
  { layout: "cover", title: "빛으로 양분을 만드는 잎", sub: "중학교 과학", picture: "새싹" },
  { layout: "points", title: "영향을 주는 것", items: [{ h: "빛", t: "셀수록 늘어요" }, { h: "온도", t: "알맞아야 해요" }] },
];
const written = (extra = {}) => JSON.stringify({ title: "광합성", look: LOOK, style: "둥근 도형", pages: PAGES, check: ["온도 값 확인"], ...extra });

const run = (context = {}, message = "광합성 발표 만들어 줘", deps = {}) =>
  executeDeckDraftSkill(
    { academyId: "test", user: { _id: "u1", userId: "teacher01" }, academy: academy(), season: null, school: null, context, message },
    { picturesEnabled: () => false, schoolNames: async () => new Set(), ...deps }
  );

const words = (value, box, sizePt = 28, color = "#14241c") => ({ type: "text", ...box, paragraphs: [{ runs: [{ text: value, sizePt, color }] }] });
const cover = JSON.stringify({
  background: "#ffffff",
  elements: [
    { type: "shape", shape: "ellipse", x: 900, y: -80, w: 500, h: 500, fill: "#f0b429" },
    words("빛으로 양분을 만드는 잎", { x: 72, y: 200, w: 800, h: 160 }, 48),
    words("중학교 과학", { x: 72, y: 380, w: 800, h: 60 }),
  ],
});
const overlapped = JSON.stringify({
  background: "#ffffff",
  elements: [
    words("영향을 주는 것", { x: 72, y: 60, w: 800, h: 90 }),
    ...["빛", "셀수록 늘어요", "온도", "알맞아야 해요"].map((value) => words(value, { x: 72, y: 80, w: 800, h: 90 })),
  ],
});

beforeEach(() => fakeProvider.reset());

test("짜임이면 모델을 한 번만 부르고 쪽과 확인할 것을 돌려준다", async () => {
  fakeProvider.reply(written({ pages: [...PAGES, { layout: "big", title: "공기 속 이산화 탄소", num: "0.04%", sub: "아주 적어요" }] }));
  const out = await run({ sourceText: "빛이 셀수록 늘어난다." });
  expect(fakeProvider.calls).toHaveLength(1);
  expect(out.skill).toBe("deck-draft");
  expect(out.draft).toMatchObject({ kind: "deck", mode: "layout", title: "광합성", look: LOOK, checks: ["온도 값 확인"], pictures: [] });
  expect(out.draft.pages.map(({ layout }) => layout)).toEqual(["cover", "points", "big"]);
  expect(out.draft.pages[0]).toEqual({ layout: "cover", title: "빛으로 양분을 만드는 잎", sub: "중학교 과학" });
  expect(out.draft.numbers).toEqual([{ title: "공기 속 이산화 탄소", numbers: ["0.04"] }]);
});

test("주제가 한마디라도 있으면 되묻는 규칙을 싣지 않고 바로 쓴다", async () => {
  for (const [at, request] of ["광합성", "광합성을 소개하는 발표 자료", "분수의 나눗셈 10쪽", "조선 후기 신분제 발표 하나 만들어 줘"].entries()) {
    fakeProvider.reply(written());
    const out = await run({}, request);
    expect(out.draft.pages).toHaveLength(2);
    const prompt = JSON.stringify(fakeProvider.calls[at]);
    expect(prompt).not.toContain("<<<ASK>>>");
    expect(prompt).toContain(`## 교사 요청\\n${request}`);
  }
});

test("만들 것의 종류만 말하면 한 번 묻고, 규칙이 가리키는 칸이 지시문에 있다", async () => {
  fakeProvider.reply("<<<ASK>>>\n- 무엇에 관한 발표인지\n<<<END_ASK>>>");
  const out = await run({ deckMood: "광합성을 배워봅시다" }, "발표 자료 하나 만들어 줘");
  expect(out).toMatchObject({ skill: "deck-draft", draft: null, ask: { allowText: true } });
  const prompt = JSON.stringify(fakeProvider.calls[0]);
  expect(prompt).toContain("「교사 요청」·「느낌」에 만들 것의 종류만 있고");
  expect(prompt).toContain("## 교사 요청");
  fakeProvider.reply(written());
  expect((await run({ askAnswered: true }, "발표 자료 하나 만들어 줘\n광합성")).draft.pages).toHaveLength(2);
});

test("요청도 자료도 없으면 모델을 부르지 않는다", async () => {
  await expect(run({}, "")).rejects.toMatchObject({ code: "AI_NEEDS_INPUT" });
  expect(fakeProvider.calls).toHaveLength(0);
});

test("쪽이 없는 답은 실패로 알린다", async () => {
  fakeProvider.reply('{"title":"광합성","pages":[]}');
  await expect(run()).rejects.toMatchObject({ code: "AI_EMPTY_RESPONSE" });
});

test("자유: 걸린 쪽은 까닭을 붙여 한 번 다시 받고, 또 걸리면 짜임으로 둔다", async () => {
  fakeProvider.reply(written({ pages: [PAGES[1]] })).reply(overlapped).reply(overlapped);
  const out = await run({ deckMode: "free" });
  expect(fakeProvider.calls).toHaveLength(3);
  expect(fakeProvider.userText(2)).toContain("겹칩니다");
  expect(out.draft.pages[0].spec).toBeUndefined();
  expect(out.draft.pages[0].layout).toBe("points");
});

test("자유: 걸리지 않은 쪽은 디자인을 싣고, 디자인할 때 자료를 다시 보내지 않는다", async () => {
  fakeProvider.reply(written({ pages: [PAGES[0]] })).reply(cover);
  const out = await run({ deckMode: "free", sourceText: "광합성은 엽록체에서 일어난다." });
  expect(out.draft.pages[0].spec.elements).toHaveLength(3);
  expect(fakeProvider.userText(0)).toContain("엽록체에서");
  expect(fakeProvider.userText(1)).not.toContain("엽록체에서");
});

test("자유: 한 쪽의 디자인을 받지 못해도 발표는 남는다", async () => {
  fakeProvider.reply(written({ pages: [PAGES[0]] })).fail(Object.assign(new Error("busy"), { status: 503 }));
  const out = await run({ deckMode: "free" });
  expect(out.draft.pages).toHaveLength(1);
  expect(out.draft.pages[0].spec).toBeUndefined();
});

test("그림: 켜져 있을 때만 낱말을 묻고, 찾은 그림의 번호를 쪽에 둔다", async () => {
  fakeProvider.reply(written());
  const pickPictures = jest.fn(async (pages) => pages.map(({ find }) => (find ? { id: "11", width: 853, height: 1280, user: "kim", page: "https://pixabay.com/photos/11/" } : null)));
  const out = await run({}, undefined, { picturesEnabled: () => true, pickPictures });
  expect(fakeProvider.userText(0)).toContain("## 그림");
  expect(out.draft.pages[0]).toMatchObject({ picture: "11", find: "새싹" });
  expect(out.draft.pages[1].picture).toBeUndefined();
  expect(out.draft.pictures).toEqual([{ id: "11", by: "kim", page: "https://pixabay.com/photos/11/" }]);

  fakeProvider.reset();
  fakeProvider.reply(written());
  const without = await run({ deckPictures: false }, undefined, { picturesEnabled: () => true, pickPictures });
  expect(fakeProvider.userText(0)).not.toContain("## 그림");
  expect(without.draft.pictures).toEqual([]);
});

test("다른 AI 앱에 맡길 때는 디자인까지 한 번에 묻고, 답에 든 디자인을 같은 검사로 본다", async () => {
  const [good, bad] = [cover, overlapped].map(JSON.parse);
  fakeProvider.reply(written({ pages: [{ ...PAGES[0], design: good }, { ...PAGES[1], design: bad }] }));
  const out = await run({ deckMode: "free", aiTaskHandoff: true });
  expect(fakeProvider.calls).toHaveLength(1);
  expect(fakeProvider.userText(0)).toContain("쪽마다의 디자인");
  expect(out.draft.pages[0].spec).toBeTruthy();
  expect(out.draft.pages[1].spec).toBeUndefined();
  expect(out.draft.pages.some((page) => "design" in page)).toBe(false);
});
