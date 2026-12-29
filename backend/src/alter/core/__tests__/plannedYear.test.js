/** 다음 해 계획의 해 없는 날짜(2026-12-28 #2847 31묶음). */
import { addMissingWeekdays, fixWrongWeekdays } from "../koDates.js";

const now = new Date("2026-12-28T06:00:00Z");

describe("다음 해 계획의 날짜", () => {
  test("맞게 적은 다음 해 요일을 지난 9월의 요일로 바꾸지 않는다", () => {
    const text = "2027학년도 2학기 축제 계획\n9월 1일(수) ~ 9월 19일(일) 공모, 10월 21일(목) 무대 설치";
    expect(fixWrongWeekdays(text, now)).toEqual({ text, fixed: 0 });
    expect(fixWrongWeekdays("강의 자료는 9월 14일(화)까지", now, undefined, "2027년 9월 17일(금) 특강").fixed).toBe(0);
  });
  test("어느 해와도 맞지 않는 요일은 말한 해로 고친다", () => {
    expect(fixWrongWeekdays("2027학년도 계획: 9월 1일(토)", now).text).toContain("9월 1일(수)");
  });
  test("요일 없는 날짜는 말한 해의 요일로 붙이고, 올해와 다음 해가 섞인 글이면 붙이지 않는다", () => {
    expect(addMissingWeekdays("2027학년도 계획: 9월 1일 공모", now).text).toContain("9월 1일(수)");
    const mixed = "2026학년도 계획을 2027학년도로 고침: 9월 1일 공모";
    expect(addMissingWeekdays(mixed, now).text).toBe(mixed);
  });
  test("지난 일의 맞는 요일과 다가올 날짜, 다음 해를 말하지 않는 글은 전과 같다", () => {
    expect(fixWrongWeekdays("2027학년도 준비: 지난 9월 1일(화) 협의회, 12월 30일(수) 회의", now).fixed).toBe(0);
    expect(addMissingWeekdays("2027학년도 예비소집 1월 8일", now).text).toContain("1월 8일(금)");
    expect(fixWrongWeekdays("9월 1일(수) 회의", now).text).toContain("9월 1일(화)");
  });
  test("다음 해 문서의 가까운 날짜에 올해 요일을 붙이거나, 다음 해에 맞게 적은 요일을 올해로 바꾸지 않는다(2026-12-29 ch-38a)", () => {
    const table = "# 2027학년도 학사 일정표\n\n| 날짜 | 요일 | 행사 |\n|---|---|---|\n| 12/13~12/15 | 월~수 | 기말 |\n| 12월 30일 | 목 | 방학식 |";
    expect(addMissingWeekdays(table, now).text).toBe(table);
    expect(fixWrongWeekdays("# 2027학년도 학사 일정표\n12월 13일(월) 기말, 12/30(목) 방학식", now).fixed).toBe(0);
    expect(fixWrongWeekdays("겨울방학식은 12/30(목)입니다.", now, undefined, "2027학년도 학사 일정표 만들어 줘").fixed).toBe(0);
    const told = "기말고사는 12/13~12/15, 방학식은 12월 30일입니다.";
    expect(addMissingWeekdays(told, now, undefined, "2027학년도 학사 일정표 만들어 줘\n시험이 며칠이지?").text).toBe(told);
    expect(addMissingWeekdays(told, now).text).toContain("12월 30일(수)");
    expect(fixWrongWeekdays("겨울방학식은 12/30(목)입니다.", now).text).toContain("12/30(수)");
  });
});
