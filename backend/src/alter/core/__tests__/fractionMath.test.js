import { addMissingWeekdays } from "../koDates.js";

const now = new Date("2026-12-28T11:00:00Z");
const put = (text) => addMissingWeekdays(text, now).text;

test("기울기와 분수를 말하다 나온 2/1은 날짜가 아니다", () => {
  for (const text of ["기울기 2를 2/1로 바꿔 오른쪽 1칸, 위로 2칸", "기울기 2는 2/1과 같다", "발문: 기울기 2/1에서 분모 1은", "가분수 3/2를 대분수로"]) expect(put(text)).toBe(text);
});

test("날짜는 그대로 요일이 붙는다", () => {
  expect(put("1/15 일차함수의 기울기")).toBe("1/15(금) 일차함수의 기울기");
  expect(put("제출은 1/29까지")).toBe("제출은 1/29(금)까지");
});
