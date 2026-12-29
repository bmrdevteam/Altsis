import { wrongWeekdayNote } from "../givenYears.js";
import { fixWrongWeekdays } from "../koDates.js";

const now = new Date("2026-12-26T03:00:00Z");
const note = (text) => wrongWeekdayNote(text, now, "Asia/Seoul");

test("적은 날짜와 요일이 다르면 실제 요일을 알린다", () => {
  expect(note("구입일 2027년 1월 13일(화)")).toContain("1월 13일은 수요일");
  expect(note("3월 5일 월요일에 체험학습 가")).toContain("3월 5일은 금요일");
});

test("맞는 날짜, 다른 해로 맞는 날짜, 요일 없는 날짜는 짚지 않는다", () => {
  expect(note("2027년 1월 13일(수) 회의")).toBe("");
  expect(note("1월 11일(월) 상담")).toBe("");
  expect(note("작년 1월 14일(수) 밤샘 독서")).toBe("");
  expect(note("1월 13일 회의")).toBe("");
});

test("달을 줄여 쓴 뒤 날짜의 요일도 앞 날짜에서 세어 맞춘다(tc-doc-keep-values)", () => {
  const fix = (text) => fixWrongWeekdays(text, now, "Asia/Seoul").text;
  expect(fix("1월 11일(월)부터 22일(토)까지")).toBe("1월 11일(월)부터 22일(금)까지");
  expect(fix("1월 11일(화) ~ 15일(목)")).toBe("1월 11일(월) ~ 15일(금)");
  expect(fix("1/11(월)~15(금)")).toBe("1/11(월)~15(금)");
  expect(fix("1월 28일(목)부터 3일(수)까지")).toBe("1월 28일(목)부터 3일(수)까지"); // 달을 넘긴 기간은 모른다
  expect(fix("1월 11일(월) 5명, 22번(가)")).toBe("1월 11일(월) 5명, 22번(가)");
});
