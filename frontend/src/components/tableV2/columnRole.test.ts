import type { TTableHeader } from "./Table";
import { isSortable, nameColumnOf } from "./columnRole";

const text = (key: string, more: Partial<TTableHeader> = {}): TTableHeader => ({ text: key, key, type: "text", ...more });

test("줄 이름은 카드 제목, 눌러서 여는 칸, 이름·제목 칸, 첫 글 칸 순서로 찾는다", () => {
  const open = jest.fn();
  expect(nameColumnOf([text("학년"), text("classTitle", { onClick: open })])?.key).toBe("classTitle");
  expect(nameColumnOf([text("tableRowIndex"), text("grade"), text("userName")])?.key).toBe("userName");
  expect(nameColumnOf([text("userName"), text("x", { card: "title" })])?.key).toBe("x");
  expect(nameColumnOf([text("tableRowIndex"), text("grade")])?.key).toBe("grade");
  expect(nameColumnOf([{ text: "", type: "checkbox" }])).toBeUndefined();
});

test("실행 칸과 열쇠 없는 칸은 세우지 않는다", () => {
  expect(isSortable(text("userName"))).toBe(true);
  expect(isSortable(text(" "))).toBe(false);
  expect(isSortable({ text: "자세히", key: "detail", type: "button" })).toBe(false);
});
