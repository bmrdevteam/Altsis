/** 발표에만 있는 스타일: 어느 갈래의 쪽이든 엔진이 받는 만큼만 그리고, 글이 읽히고, 입은 것을 색으로 알아본다. */
import { contrastRatio } from "utils/themeGenerator";
import { DECK_LOOK_IDS, DECK_LOOKS, isOwnDeckLook, TDeckLook } from "./deckLooks";
import { wornDeckLook, wornLook } from "./docWorn";
import { LOOK_IDS, LOOKS } from "./looks";
import { MOODS, moodsIn, moodsOf } from "./moods";
import { artSvg, deckArtSvg } from "./render/art";
import { drawPage } from "./render/deck";
import { MOST_STROKES } from "./render/deckPen";
import type { TItem, TSlidePage } from "./types";

/** 엔진이 쪽 하나에 받는 요소의 수. 그림 하나가 더 들어갈 자리를 남긴다(deck/ieum의 page-spec.ts) */
const MOST_PARTS = 47;
const SMALLEST = 18;
const READABLE = 4.5;

const items = (count: number): TItem[] => Array.from({ length: count }, (_, i) => ({ title: `살펴볼 점 ${i + 1}`, text: "빛의 세기에 따라 달라져요" }));
/** 서버가 한 쪽에 담는 가장 많은 수(aiDrafts/skills/deck/contract.js) */
const PAGES: TSlidePage[] = [
  { kind: "cover", kicker: "과학", title: "빛과 잎", sub: "중학교 1학년", foot: "한빛학교" },
  { kind: "agenda", title: "차례", items: items(6) },
  { kind: "statement", kicker: "물음", title: "왜 푸를까요?", text: "이야기해 봅시다" },
  { kind: "points", title: "나눠 보기", lead: "넷으로 나눕니다", items: items(4) },
  { kind: "steps", title: "순서", items: items(5) },
  { kind: "figures", title: "수", items: items(4).map((item) => ({ ...item, value: "21%", label: item.title })) },
  { kind: "compare", title: "견주기", sides: [{ title: "낮", items: ["하나", "둘"] }, { title: "밤", items: ["하나"] }] },
  { kind: "table", title: "표", rows: [["때", "하는 일"], ["낮", "광합성"]] },
  { kind: "end", title: "고맙습니다", text: "물음과 답", foot: "끝" },
];
const OWN = DECK_LOOK_IDS.filter(isOwnDeckLook);
type TDrawn = { type: string; geometry?: { commands: unknown[] }; paragraphs?: { runs: { sizePt: number; color: string }[] }[] };
const drawn = (page: TSlidePage, look: TDeckLook) => drawPage(page, look, 0).elements as unknown as TDrawn[];
const cases = OWN.flatMap((id) => PAGES.map((page) => [id, page.kind, page] as const));

test("문서와 시트는 여섯, 발표는 열여섯에서 고른다", () => {
  expect(LOOK_IDS).toHaveLength(6);
  expect(DECK_LOOK_IDS).toHaveLength(16);
  LOOK_IDS.forEach((id) => expect(DECK_LOOKS[id]).toBe(LOOKS[id]));
});

test.each(cases)("%s · %s: 엔진이 받는 만큼 그리고, 글은 작지 않고 스타일의 색이다", (id, _kind, page) => {
  const look = DECK_LOOKS[id];
  const parts = drawn(page, look);
  expect(parts.length).toBeLessThanOrEqual(MOST_PARTS);
  parts.forEach(({ geometry }) => expect(geometry?.commands.length ?? 0).toBeLessThanOrEqual(MOST_STROKES));
  const { ink, dim, main, on, onDim, deep, spark, soft, art } = look;
  const runs = parts.flatMap(({ paragraphs = [] }) => paragraphs.flatMap((line) => line.runs));
  runs.forEach(({ sizePt, color }) => {
    expect(sizePt).toBeGreaterThanOrEqual(SMALLEST);
    // 갈아입힐 때 다음 스타일의 색으로 옮기려면 스타일에 적힌 색이어야 한다
    expect([ink, dim, main, on, onDim, deep, spark, soft, ...art, "#ffffff"]).toContain(color);
  });
});

test.each(cases)("%s · %s: 쪽 하나만 보아도 입은 스타일을 알아본다", (id, _kind, page) => {
  expect(wornDeckLook(JSON.stringify(drawPage(page, DECK_LOOKS[id], 0)))).toBe(id);
});

test("함께 쓰는 여섯은 발표에서도 그대로 알아본다", () => {
  LOOK_IDS.forEach((id) => {
    const text = PAGES.map((page) => JSON.stringify(drawPage(page, DECK_LOOKS[id], 0))).join();
    expect([wornDeckLook(text), wornLook(text)]).toEqual([id, id]);
  });
});

test.each(OWN)("%s: 글자색이 바탕과 짙은 면에서 읽힌다", (id) => {
  const { paper, ink, dim, main, deep, on } = DECK_LOOKS[id];
  [ink, dim].forEach((color) => expect(contrastRatio(color, paper)).toBeGreaterThanOrEqual(READABLE));
  expect(contrastRatio(on, deep)).toBeGreaterThanOrEqual(READABLE);
  expect(contrastRatio(main, paper)).toBeGreaterThanOrEqual(3);
});

test("표지의 짜임이 스타일마다 다르다", () => {
  const shapes = DECK_LOOK_IDS.map((id) => (isOwnDeckLook(id) ? deckArtSvg(DECK_LOOKS[id]) : artSvg(LOOKS[id])).replace(/#[0-9a-f]{6}/g, ""));
  expect(new Set(shapes).size).toBe(DECK_LOOK_IDS.length);
});

test("발표에서는 모든 분위기를 고를 수 있고, 문서에는 고를 것이 있는 분위기만 보인다", () => {
  expect(moodsIn(DECK_LOOK_IDS)).toEqual([...MOODS]);
  MOODS.forEach((mood) => expect(DECK_LOOK_IDS.filter((id) => moodsOf(id).includes(mood)).length).toBeGreaterThan(1));
  expect(moodsIn(LOOK_IDS)).toEqual(["calm", "formal", "warm", "bold", "lively"]);
});
