import { actionColumnsAtEnd, stickyOffsets } from "./useStickyEnd";

test("줄 끝에서 이어지는 실행 칸만 센다", () => {
  const text = { type: "text" };
  const button = { type: "button" };
  expect(actionColumnsAtEnd([text, button, text])).toBe(0);
  expect(actionColumnsAtEnd([button, text, button, { type: "rowEdit" }])).toBe(2);
  expect(actionColumnsAtEnd([text, { type: "status" }])).toBe(0);
  expect(actionColumnsAtEnd([text, { type: "status", stickyEnd: true }])).toBe(1);
  expect(actionColumnsAtEnd([])).toBe(0);
});

test("표가 넘칠 때만, 뒤 칸의 너비만큼 떨어뜨려 붙인다", () => {
  expect(stickyOffsets([80, 100], 1000, 1400)).toEqual([0, 80]);
  expect(stickyOffsets([80, 100], 1000, 1000)).toBeNull();
  expect(stickyOffsets([], 1000, 1400)).toBeNull();
});

test("휴대폰에서 내용을 가릴 만큼 넓으면 붙이지 않는다", () => {
  expect(stickyOffsets([80, 80, 80], 360, 900)).toBeNull();
  expect(stickyOffsets([72], 360, 900)).toEqual([0]);
});
