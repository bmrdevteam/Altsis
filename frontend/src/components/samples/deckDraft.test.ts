import { slideOf } from "./deckDraft";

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
