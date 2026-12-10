import { addMissingWeekdays, fixWrongWeekdays, groundWeekdays, koWeekday } from "../koDates.js";

// 2026-12-11(금) 08:30 한국 시간.
const NOW = new Date("2026-12-10T23:30:00Z");

describe("한국어 날짜 요일 맞추기", () => {
  test("요일 계산", () => {
    expect(koWeekday(Date.UTC(2026, 11, 15))).toBe("화");
  });

  test("틀린 요일은 모양을 지키며 고친다(2026-12-11 실측: 상담 주간 15일을 월요일로 씀)", () => {
    expect(fixWrongWeekdays("12월 15일(월)부터 12월 19일(금)까지", NOW)).toEqual({
      text: "12월 15일(화)부터 12월 19일(토)까지",
      fixed: 2,
    });
    expect(fixWrongWeekdays("12/12(일) 모임, 12/13 (토요일)", NOW).text).toBe("12/12(토) 모임, 12/13 (일요일)");
    expect(fixWrongWeekdays("2026-12-15(수), 2026.12.16.(목)", NOW).text).toBe("2026-12-15(화), 2026.12.16.(수)");
    expect(fixWrongWeekdays("12월 15일 월요일", NOW).text).toBe("12월 15일 화요일");
    expect(fixWrongWeekdays("12월 15일(화)", NOW).fixed).toBe(0);
  });

  test("해가 없으면 지금과 가까운 해로 본다", () => {
    expect(fixWrongWeekdays("1월 5일(월) 개학", NOW).text).toBe("1월 5일(화) 개학");
    expect(fixWrongWeekdays("11월 2일(일)", NOW).text).toBe("11월 2일(월)");
  });

  test("빠진 요일은 'M월 D일'과 ISO 날짜에만 붙이고, 분수·매년·먼 날짜·시각 붙은 ISO는 두지 않는다", () => {
    expect(addMissingWeekdays("신청은 12월 14일까지, 행사 12월 15일 오후 3시", NOW).text).toBe(
      "신청은 12월 14일(월)까지, 행사 12월 15일(화) 오후 3시"
    );
    expect(addMissingWeekdays("기한 2026-12-18", NOW).text).toBe("기한 2026-12-18(금)");
    const kept = "1/2 남음. 매년 3월 1일. 2010년 3월 1일 출생. 2026-12-18T09:00. 12월 15일 화요일. 12월 16일(수)";
    expect(addMissingWeekdays(kept, NOW)).toEqual({ text: kept, added: 0 });
  });

  test("groundWeekdays는 기본으로 고치기만 하고, insertMissing일 때 붙인다", () => {
    expect(groundWeekdays("12월 15일 회의", { now: NOW }).text).toBe("12월 15일 회의");
    expect(groundWeekdays("12월 15일 회의, 12/16(월)", { now: NOW, insertMissing: true })).toEqual({
      text: "12월 15일(화) 회의, 12/16(수)",
      fixed: 1,
      added: 1,
    });
  });
});
