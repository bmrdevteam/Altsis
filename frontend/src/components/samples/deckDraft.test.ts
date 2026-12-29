import type { TWornPage } from "components/deck/deckBundle";
import { slideOf } from "./deckDraft";
import { LOOKS } from "./looks";
import { drawPage } from "./render/deck";
import { placed, readDeckPage, wordsOf } from "./render/deckRead";

const points = (...heads: string[]) => slideOf({ layout: "points", title: "제목", items: heads.map((h) => ({ h, t: "설명" })) }).kind;

test("수와 단위로 된 항목은 크게 보이고, 차례나 때를 말하는 수는 보통 항목으로 둔다", () => {
  expect(points("300명", "24학급", "98%")).toBe("figures");
  expect(points("45명", "12명")).toBe("figures");
  expect(points("3월", "4월", "10월")).not.toBe("figures");
  expect(points("1교시", "2교시")).not.toBe("figures");
  expect(points("빛", "물")).toBe("points");
});

test("설명이 몇 항목에만 있으면 한 줄로 잇는다", () => {
  expect(slideOf({ layout: "list", title: "제목", items: [{ h: "빛", t: "햇빛" }, { h: "물" }] })).toMatchObject({
    kind: "agenda",
    items: [{ title: "빛: 햇빛", text: "" }, { title: "물", text: "" }],
  });
});

test("제목 칸이 더 넓던 때 만든 발표의 줄도 알아본다", () => {
  const content = { kind: "agenda" as const, title: "까닭", items: [{ title: "먹이의 출발점이다", text: "에너지의 시작" }, { title: "산소", text: "숨 쉬는 데 필요" }] };
  const spec = drawPage(content, LOOKS.indigo, 2);
  const titles = content.items.map((item) => item.title);
  const page = (wider: number) => ({
    bg: spec.background,
    parts: placed(spec).map((part, id) => ({
      id: `${id}`, kind: part.type, x: part.x, y: part.y, w: part.w + (titles.includes(wordsOf(part)) ? wider : 0), h: part.h, fill: part.fill,
      ...(part.paragraphs && { lines: part.paragraphs.map(({ runs }) => ({ runs: runs.map(({ text }) => ({ text })) })) }),
    })),
  }) as unknown as TWornPage;
  for (const wider of [0, 20]) expect(readDeckPage(page(wider), LOOKS.indigo, 2)?.content).toMatchObject({ title: "까닭", items: content.items });
  expect(readDeckPage(page(60), LOOKS.indigo, 2)).toBeNull();
});
