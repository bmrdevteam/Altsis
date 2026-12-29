import { addRowIsBlank } from "./addRowIsBlank";

test("이름 칸이 비면 고르기 칸에 값이 있어도 빈 줄이다(#2566)", () => {
  const header = [{ key: "label", type: "input" }, { key: "type", type: "select" }, { key: "auth", type: "select" }];
  expect(addRowIsBlank(header, { label: "", type: "input", auth: "teacher" })).toBe(true);
  expect(addRowIsBlank(header, { label: "수행평가", type: "input", auth: "teacher" })).toBe(false);
});

test("string-array 표(열쇠 0)도 빈 칸이면 빈 줄", () => {
  expect(addRowIsBlank([{ key: "0", type: "text" }], { "0": " " })).toBe(true);
  expect(addRowIsBlank([{ key: "0", type: "text" }], { "0": "101호" })).toBe(false);
});
