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

test("뒤 수가 같은 점수가 함께 있으면 12/20은 점수다(ch-52a)", () => {
  const text = "- 동이: 전체 15/20\n- 별이: 전체 20/20\n- 산이: 덧셈 7/10, 전체 12/20";
  expect(put(text)).toBe(text);
  expect(put("회의 12/20, 방학식 12/30")).toBe("회의 12/20(일), 방학식 12/30(수)");
});
