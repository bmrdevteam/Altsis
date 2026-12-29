import { groundWeekdays } from "../koDates.js";
import { addMissingWeekdays, fixWrongWeekdays } from "../koDates.js";
import { distantYearBefore } from "../distantYear.js";

const now = new Date("2026-12-26T05:00:00Z");
const HISTORY = "1884년 12월, 조선에서 큰 사건이 일어났습니다.\n음력 10월 17일(양력 12월 4일), 우정총국 낙성식 날";

describe("먼 해를 말하는 글의 날짜", () => {
  test("역사 글의 해 없는 날짜에 올해 요일을 붙이지 않는다", () => {
    expect(addMissingWeekdays(HISTORY, now).text).toBe(HISTORY);
  });
  test("역사 글에 맞게 적힌 그해 요일을 올해 요일로 고치지 않고, 틀린 것은 그해로 고친다", () => {
    expect(fixWrongWeekdays("1884년의 일입니다. 12월 4일(목)", now).fixed).toBe(0);
    expect(fixWrongWeekdays("1884년의 일입니다. 12월 4일(금)", now).text).toContain("12월 4일(목)");
  });
  test("올해·작년을 말하는 학교 글은 전과 같다", () => {
    expect(addMissingWeekdays("2025년 계획을 고쳤습니다. 12월 30일 회의", now).text).toContain("12월 30일(수)");
  });
  test("먼 해 뒤에 올해를 다시 말하면 올해 날짜다", () => {
    expect(distantYearBefore("1998년 개교, 2026년 행사는 12월 30일", 24, now.getTime())).toBe(0);
    expect(distantYearBefore("1998년 개교 12월 30일", 10, now.getTime())).toBe(1998);
  });
});

test("기간의 끝 날짜는 시작보다 앞설 수 없다(rg-text-after-doc)", () => {
  const at = { now: new Date("2026-12-29T02:00:00Z"), zone: "Asia/Seoul", insertMissing: true };
  expect(groundWeekdays("2027년 3월 10일부터 12월 15일까지", at).text).toBe("2027년 3월 10일(수)부터 12월 15일(수)까지");
  expect(groundWeekdays("3월 10일(수)부터 12월 15일(화)까지", at).text).toBe("3월 10일(수)부터 12월 15일(수)까지");
  expect(groundWeekdays("2026년 12월 28일 ~ 1월 8일", at).text).toBe("2026년 12월 28일(월) ~ 1월 8일(금)");
  expect(groundWeekdays("2026년 3월 2일부터 12월 18일까지", at).text).toBe("2026년 3월 2일(월)부터 12월 18일(금)까지");
});
