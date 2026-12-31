import { groundWeekdays } from "../koDates.js";

const now = new Date("2026-12-31T03:00:00Z");
const ground = (text) => groundWeekdays(text, { now, zone: "Asia/Seoul", insertMissing: true }).text;

describe("글 안의 요일들이 함께 가리키는 해", () => {
  test("12월 말에 쓴 여름 계획의 맞는 요일은 그대로 두고, 요일 없는 날짜에는 그 해의 요일을 붙인다", () => {
    const out = ground("| 7/5(월) | 수칙 |\n| 7/7(수) | 다짐 |\n\n- 마네킹 (7/2 대여)");
    expect(out).toContain("7/5(월)");
    expect(out).toContain("7/7(수)");
    expect(out).toContain("7/2(금)");
  });

  test("요일 하나만으로는 해를 정하지 않는다", () => {
    expect(ground("7월 5일(월) 하루")).toContain("7월 5일(일)");
  });

  test("하나라도 다가올 해와 어긋나면 전처럼 가까운 해로 본다", () => {
    expect(ground("7/5(월), 7/7(화)")).toContain("7/5(일)");
  });

  test("가까운 해가 앞날이면 올해 요일로 잘못 적은 봄 날짜를 고친다", () => {
    expect(ground("3/3(화), 3/10(화)")).toBe("3/3(수), 3/10(수)");
  });
});
