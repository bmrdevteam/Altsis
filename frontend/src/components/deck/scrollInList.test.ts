import { scrollInList } from "./scrollInList";

const at = (element: HTMLElement, top: number, height: number) => {
  element.getBoundingClientRect = () => ({ top, bottom: top + height, left: 0, right: 100 }) as DOMRect;
  return element;
};
const screenOf = (rowTop: number) => {
  const list = at(document.createElement("ol"), 500, 300);
  const row = at(document.createElement("li"), rowTop, 80);
  row.scrollIntoView = jest.fn();
  list.append(row);
  list.scrollTop = 100;
  scrollInList(list, row);
  expect(row.scrollIntoView).not.toHaveBeenCalled();
  return list.scrollTop;
};

test("목록 밖으로 나간 줄만큼만 목록을 움직인다", () => {
  expect(screenOf(790)).toBe(170);
  expect(screenOf(460)).toBe(60);
});

test("목록 안에 보이는 줄이면 그대로 둔다", () => {
  expect(screenOf(500)).toBe(100);
});

test("목록이나 줄이 없으면 아무것도 하지 않는다", () => {
  expect(() => scrollInList(null)).not.toThrow();
  expect(() => scrollInList(document.createElement("ol"))).not.toThrow();
});
