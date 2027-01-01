import { givenYearsNote as yearsNote, restateGivenYears as restateYears } from "../givenYears.js";
import { restateGivenYears } from "../givenYears.js";

describe("사용자가 해 없이 준 날짜(기준선 8회차)", () => {
  const now = new Date("2026-12-16T03:00:00Z");

  test("초안이 다른 해로 적은 날짜만 고친다", () => {
    const out = restateGivenYears("졸업식은 2026년 1월 30일입니다.", "졸업식 1/30 안내문 써 줘", now);
    expect(out).toEqual({ text: "졸업식은 2027년 1월 30일입니다.", changed: 1 });
  });

  test("요청에 없는 날짜와 사용자가 해를 적은 날짜는 그대로 둔다", () => {
    expect(restateGivenYears("2026년 1월 30일", "안내문 써 줘", now).changed).toBe(0);
    expect(restateGivenYears("2026년 1월 30일", "2026년 1월 30일 일을 써 줘", now).changed).toBe(0);
  });
});

describe("요일로 해가 확실한 날짜(답 글·턴 앞 줄)", () => {
  const now = new Date("2026-12-26T03:00:00Z");
  const ask = "상담 시간표 짜 줘. 1월 11일(월)~13일(수), 매일 15:00";

  test("12월에 말한 1월 날짜를 다음 해로 알려 주고, 사이 날과 끝날까지 답을 고친다", () => {
    expect(yearsNote(ask, now)).toContain("2027년 1월 11일(월)");
    const fixed = restateYears("2026년 1월 11일(일), 2026년 1월 12일, 2026년 1월 13일(화)", ask, now, undefined, { proven: true }).text;
    expect(fixed).toContain("2027년 1월 11일");
    expect(fixed).toContain("2027년 1월 12일");
    expect(fixed).toContain("2027년 1월 13일");
  });

  test("요일 없이 말한 날짜는 지난 날일 수 있어 답의 해를 바꾸지 않는다", () => {
    const past = "1월 15일에 올린 글 찾아줘";
    expect(yearsNote(past, now)).toBe("");
    expect(restateYears("2026년 1월 15일에 올린 글입니다.", past, now, undefined, { proven: true }).changed).toBe(0);
  });

  test("요일이 지난 해와 맞으면 지난 해다", () => {
    expect(yearsNote("1월 15일(목) 회의록 찾아줘", now)).toBe("");
  });
});

test("요일로 다음 해가 정해진 날짜를 초안이 맞게 적었으면 가까운 해로 바꾸지 않는다", () => {
  const winter = new Date("2026-12-27T01:00:00Z");
  expect(restateGivenYears("2027년 10월 15일(금) 축제", "10월 15일 금요일 축제 안내문", winter, "Asia/Seoul").text).toBe("2027년 10월 15일(금) 축제");
  expect(restateGivenYears("2026년 10월 15일 축제", "10월 15일 금요일 축제 안내문", winter, "Asia/Seoul").text).toBe("2027년 10월 15일 축제");
});

test("다음 해 계획의 끝날처럼 해를 줄여 쓴 날짜를 지난해로 바꾸지 않고, 지난해로 적은 것은 다음 해로 고친다", () => {
  const now = new Date("2026-12-28T08:00:00Z");
  const span = "2027년 5월 17일부터 7월 16일까지 운영하고 11월 5일에 마칩니다. 회의록 써 줘";
  expect(restateGivenYears("2027년 7월 16일에 실시, 2027년 11월 5일 마침", span, now, "Asia/Seoul").text).toBe("2027년 7월 16일에 실시, 2027년 11월 5일 마침");
  expect(restateGivenYears("2026년 7월 16일에 실시", span, now, "Asia/Seoul").text).toBe("2027년 7월 16일에 실시");
  expect(restateGivenYears("2026년 7월 16일 기록", "7월 16일 회의록 써 줘", now, "Asia/Seoul").text).toBe("2026년 7월 16일 기록");
});

test("앞 대화에서 해와 함께 정한 날짜는 이번 말에 해가 없어도 바꾸지 않는다", () => {
  const now = new Date("2026-12-28T10:00:00Z");
  const said = "7월 14일 방학식은 오전 10시야.";
  expect(restateGivenYears("2027년 7월 14일 방학식", said, now, undefined, { heard: "2027년 7월 14일 방학식을 넣어 줘" }).text).toBe("2027년 7월 14일 방학식");
  expect(restateGivenYears("2027년 7월 14일 방학식", said, now, undefined, { heard: "2027학년도 학사 일정표 써 줘" }).text).toBe("2027년 7월 14일 방학식");
  expect(restateGivenYears("2027년 7월 14일 방학식", said, now).text).toBe("2026년 7월 14일 방학식");
});

describe("요일은 지난해에만 맞고 다가올 그날이 더 가까운 날짜(#2847 154·155묶음)", () => {
  const now = new Date("2027-01-01T01:00:00Z");
  const ask = "날짜는 4월 10일 금요일이야. 장소는 강당이야.";

  test("두 날을 함께 알리고 해를 코드가 정하지 않는다", () => {
    const note = yearsNote(ask, now);
    expect(note).toContain("2026년 4월 10일(금)");
    expect(note).toContain("2027년 4월 10일(토)");
    expect(restateGivenYears("일시: 2026년 4월 10일(금)", ask, now).changed).toBe(0);
  });

  test("지난해 날이 더 가깝거나 요일이 다가올 해와 맞으면 하나로 정한다", () => {
    expect(yearsNote("10월 12일 월요일에 다친 일", now)).toContain("해는 2026년 10월 12일(월)");
    expect(yearsNote("4월 10일 토요일", now)).toBe("");
  });
});
