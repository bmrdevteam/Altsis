import { shiftIntoView } from "./useKeepInView";

test("화면 안이면 그대로, 옆으로 나가면 그만큼만 옮긴다", () => {
  expect(shiftIntoView(100, 300, 1440)).toBe(0);
  expect(shiftIntoView(1300, 1520, 1440)).toBe(-88);
  expect(shiftIntoView(-30, 190, 1440)).toBe(38);
});

test("화면보다 넓은 창은 왼쪽을 맞춘다", () => {
  expect(shiftIntoView(100, 500, 375)).toBe(-92);
});
