/** 발표 초안의 쪽 정리(contract), 색(look), 「자유」의 쪽 검사(pageDesign). */
import { newTexts, readDeck, strangeNumbers } from "../../src/services/aiDrafts/skills/deck/contract.js";
import { contrast, LOOKS, MIN_CONTRAST, readLook } from "../../src/services/aiDrafts/skills/deck/look.js";
import { checkDesign } from "../../src/services/aiDrafts/skills/deck/pageDesign.js";

const items = (count) => Array.from({ length: count }, (_, at) => ({ h: `항목 ${at + 1}`, t: "설명" }));
const pagesOf = (...pages) => readDeck({ title: "발표", pages }).pages;
const LOOK = LOOKS[0];

describe("쪽 정리", () => {
  test("항목이 많으면 자르지 않고 쪽을 나눈다", () => {
    const pages = pagesOf({ layout: "steps", title: "실험", items: items(7) });
    expect(pages.map((page) => page.items.length)).toEqual([5, 2]);
  });

  test("표는 머리를 되풀이하며 나누고, 줄마다 칸 수를 맞춘다", () => {
    const rows = [["이름", "값", "뜻"], ...Array.from({ length: 9 }, (_, at) => [`가${at}`, "1"])];
    const pages = pagesOf({ layout: "table", title: "결과", rows });
    expect(pages.map((page) => page.rows.length)).toEqual([8, 3]);
    expect(pages[1].rows[0]).toEqual(["이름", "값", "뜻"]);
    expect(pages.flatMap((page) => page.rows).every((row) => row.length === 3)).toBe(true);
  });

  test("칸이 빈 짜임은 남은 글로 글머리 쪽이 된다", () => {
    expect(pagesOf({ layout: "compare", title: "견주기", sides: [{ h: "물", items: ["뿌리"] }] })[0]).toEqual({
      layout: "list", title: "견주기", items: [{ h: "물" }, { h: "뿌리" }],
    });
    expect(pagesOf({ layout: "모름", title: "하나", items: ["글"] })[0].layout).toBe("list");
    expect(readDeck({ pages: [{ layout: "list", items: ["제목 없음"] }] })).toBeNull();
  });

  test("요청과 자료에 없는 수를 짚는다. 한 자리 수는 뺀다", () => {
    const pages = [{ layout: "big", title: "넓이", num: "1,200㎡", sub: "3가지" }, { layout: "big", title: "해", num: "2026" }];
    expect(strangeNumbers(newTexts(pages), "2026년 계획")).toEqual([{ title: "넓이", numbers: ["1200"] }]);
  });
});

describe("색", () => {
  test("정해 둔 색은 모두 읽히는 짝이고, 읽히지 않는 색은 정해 둔 색으로 바꾼다", () => {
    for (const look of LOOKS) {
      expect(readLook(look)).toEqual(look);
      expect(contrast(look.on, look.deep)).toBeGreaterThan(MIN_CONTRAST);
    }
    expect(readLook({ ...LOOK, ink: "#eeeeee" })).toEqual(LOOKS[0]);
    expect(readLook({ bg: "흰색" }, 4)).toEqual(LOOKS[1]);
  });
});

describe("쪽 디자인 검사", () => {
  const page = { layout: "ask", title: "식물은 어떻게 자랄까요?", picture: "11" };
  const text = (value, box, run = {}) => ({ type: "text", ...box, paragraphs: [{ runs: [{ text: value, sizePt: 40, color: "#14241c", ...run }] }] });
  const image = { type: "image", x: 640, y: 0, w: 640, h: 720, url: "https://example.com/a.png" };
  const title = (box, run) => text(page.title, box, run);
  const check = (elements, over = {}) => checkDesign({ background: "#ffffff", elements, ...over }, page, LOOK);

  test("그림 주소는 버리고 이 쪽의 그림을 놓는다", () => {
    const { spec, problems } = check([image, title({ x: 60, y: 200, w: 540, h: 200 })]);
    expect(problems).toEqual([]);
    expect(spec.elements[0].url).toBe("11");
  });

  test("글자는 칸에 맞게 줄이고 읽히지 않는 색은 바꾼다", () => {
    const { spec, problems } = check([image, title({ x: 60, y: 200, w: 540, h: 90 }, { sizePt: 80, color: "#ffffff" })]);
    expect(problems).toEqual([]);
    const [run] = spec.elements[1].paragraphs[0].runs;
    expect(run.sizePt).toBeLessThan(80);
    expect(contrast(run.color, "#ffffff")).toBeGreaterThan(MIN_CONTRAST);
  });

  test.each([
    ["그림 위의 글", [image, title({ x: 700, y: 200, w: 500, h: 200 })], "그림 위"],
    ["빠진 글", [image, text("식물", { x: 60, y: 200, w: 540, h: 200 })], "빠진 글"],
    ["지어낸 글", [image, title({ x: 60, y: 200, w: 540, h: 200 }), text("광합성 특강 안내", { x: 60, y: 500, w: 540, h: 90 })], "없는 글"],
    ["가려진 글", [title({ x: 60, y: 200, w: 540, h: 200 }), { type: "shape", shape: "rect", x: 0, y: 0, w: 640, h: 720, fill: "#e7f0ea" }, image], "가려집니다"],
    ["그림 빠짐", [title({ x: 60, y: 200, w: 540, h: 200 })], "그림을 놓지"],
    ["너무 긴 글", [image, title({ x: 60, y: 200, w: 60, h: 40 })], "칸을 키우세요"],
  ])("%s은(는) 까닭으로 돌려준다", (_, elements, reason) => {
    expect(check(elements).problems.join(" ")).toContain(reason);
  });

  test("색 띠의 끝에 붙은 글은 안쪽으로 들인다", () => {
    const text = (x) => ({ type: "text", x, y: 110, w: 400, h: 60, paragraphs: [{ runs: [{ text: page.title, sizePt: 24, color: "#111111" }] }] });
    const band = { type: "shape", shape: "rect", x: 100, y: 100, w: 500, h: 80, fill: "#eeeeee" };
    const at = (x) => check([band, text(x)]).spec.elements[1];
    expect([at(100).x, at(100).w, at(140).x]).toEqual([116, 384, 140]);
  });

  test("그림 위라도 색을 채운 도형을 깔면 된다", () => {
    const panel = { type: "shape", shape: "rect", x: 680, y: 180, w: 560, h: 260, fill: "#173f2e" };
    expect(check([image, panel, title({ x: 700, y: 200, w: 500, h: 200 }, { color: "#ffffff" })]).problems).toEqual([]);
  });

  test("읽을 수 없는 답은 spec이 없다", () => {
    expect(checkDesign(null, page, LOOK).spec).toBeNull();
    expect(check([]).spec).toBeNull();
  });
});
