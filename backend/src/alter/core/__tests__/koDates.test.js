import {
  addMissingWeekdays,
  anchorRelativeDates,
  calendarLines,
  fixRelativeDateMismatch,
  fixWrongWeekdays,
  groundWeekdays,
  koWeekday,
  relativeDatesNote,
  inheritWeekWords,
  mentionedDates,
  yearOnOtherYearDates,
} from "../koDates.js";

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

describe("상대 날짜에 실제 날짜 붙이기(2026-12-11 실측: 문자 안내에 '다음 주 금요일'만 남음)", () => {
  // 2026-12-11(금) 09:30 한국 시간
  const FRI = new Date("2026-12-11T00:30:00Z");

  test("주+요일 말은 월요일 시작 주로 풀고, 같은 말은 처음 한 번만 붙인다", () => {
    expect(anchorRelativeDates("다음 주 금요일 공개수업. 다음주 금요일까지 회신", { now: FRI }).text).toBe(
      "다음 주 금요일(12월 18일) 공개수업. 다음주 금요일까지 회신"
    );
    expect(anchorRelativeDates("이번 주 일요일, 지난주 월요일, 다다음 주 화요일", { now: FRI }).text).toBe(
      "이번 주 일요일(12월 13일), 지난주 월요일(11월 30일), 다다음 주 화요일(12월 22일)"
    );
  });

  test("앞에 말한 일의 다음 주는 오늘로 세지 않는다(ch-38a)", () => {
    for (const text of [
      "중간고사가 10월 14일(목)에 끝나고, 그 다음 주 금요일입니다.",
      "시험이 끝난 다음 주 금요일이 맞습니다.",
      "중간고사가 10/14(목)에 끝나므로 다음 주 금요일은 **10/22(금)입니다**.",
      "끝난 다음 주 금요일이 10월 22일(금)입니다.",
      "중간고사가 10월 14일에 끝나므로 다음 주 금요일은 10월 22일(금)입니다.",
    ]) expect(anchorRelativeDates(fixRelativeDateMismatch(text, FRI).text, { now: FRI }).text).toBe(text);
    expect(anchorRelativeDates("시험은 10월 14일에 끝납니다. 다음 주 금요일까지 내 주세요.", { now: FRI }).text).toContain("다음 주 금요일(12월 18일)까지");
  });

  test("이미 날짜가 붙었거나 반복 표현이면 그대로 둔다", () => {
    expect(anchorRelativeDates("다음 주 금요일(12/18) 행사", { now: FRI }).text).toBe("다음 주 금요일(12/18) 행사");
    expect(anchorRelativeDates("다음 주 금요일 12월 18일 행사", { now: FRI }).text).toBe("다음 주 금요일 12월 18일 행사");
    expect(anchorRelativeDates("매주 금요일 동아리", { now: FRI }).text).toBe("매주 금요일 동아리");
  });

  test("오늘·내일은 dayWords일 때만, 다른 낱말의 일부는 건너뛴다", () => {
    expect(anchorRelativeDates("내일은 행사", { now: FRI }).text).toBe("내일은 행사");
    expect(anchorRelativeDates("내일은 행사, 내일 다시", { now: FRI, dayWords: true }).text).toBe(
      "내일(12월 12일 토요일)은 행사, 내일 다시"
    );
    expect(anchorRelativeDates("오늘날 학교와 어제오늘 일", { now: FRI, dayWords: true }).text).toBe(
      "오늘날 학교와 어제오늘 일"
    );
    expect(anchorRelativeDates("내일(토) 행사", { now: FRI, dayWords: true }).text).toBe("내일(토) 행사");
  });

  test("일요일 밤 한국 시간은 아직 그 주다", () => {
    const sunNight = new Date("2026-12-13T14:59:00Z");
    expect(anchorRelativeDates("다음 주 월요일", { now: sunNight }).text).toBe("다음 주 월요일(12월 14일)");
  });
});

describe("모델에게 주는 달력", () => {
  test("어제·내일·모레와 이번 주·다음 주 날짜를 요일과 함께 늘어놓는다", () => {
    const lines = calendarLines(new Date("2026-12-11T00:30:00Z")).split("\n");
    expect(lines[0]).toBe("어제 12/10(목), 내일 12/12(토), 모레 12/13(일)");
    // 캘린더 주간 보기와 같은 일요일 시작(#901 12/15 재검증: 화요일에 월~일로 읽어 12/13 일정이 빠졌다).
    expect(lines[1]).toBe("이번 주(일~토): 12/6(일) 12/7(월) 12/8(화) 12/9(수) 12/10(목) 12/11(금) 12/12(토)");
    expect(lines[2]).toBe("다음 주(일~토): 12/13(일) 12/14(월) 12/15(화) 12/16(수) 12/17(목) 12/18(금) 12/19(토)");
    expect(lines[3]).toBe("그다음 월요일: 12/21, 12/28");
    expect(lines[4]).toBe("1월은 2027년");
  });

  test("일요일에는 이번 주를 캘린더 화면과 같은 일~토로, 요일 말은 월요일 시작 주로 준다(#901)", () => {
    const lines = calendarLines(new Date("2026-12-13T00:30:00Z")).split("\n");
    expect(lines[1]).toBe("이번 주(캘린더 일~토): 12/13(일) 12/14(월) 12/15(화) 12/16(수) 12/17(목) 12/18(금) 12/19(토)");
    expect(lines[2]).toMatch(/^다음 주 요일\(월~일\): 12\/14\(월\)/);
    expect(anchorRelativeDates("다음 주 월요일", { now: new Date("2026-12-13T00:30:00Z") }).text).toBe("다음 주 월요일(12월 14일)");
  });

  test("월요일에도 이번 주는 그 주 일요일부터다", () => {
    const lines = calendarLines(new Date("2026-12-13T15:00:00Z")).split("\n");
    expect(lines[1]).toMatch(/^이번 주\(일~토\): 12\/13\(일\) 12\/14\(월\)/);
  });
});

describe("해 없는 M/D에 요일 붙이기", () => {
  const FRI = new Date("2026-12-11T00:30:00Z");
  test("가까운 날짜만 붙이고 분수·점수는 그대로 둔다", () => {
    expect(addMissingWeekdays("12/10, 12/11, 12/12 일정", FRI).text).toBe("12/10(목), 12/11(금), 12/12(토) 일정");
    expect(addMissingWeekdays("출석 3/4, 1/2학기, 점수 9/10", FRI).text).toBe("출석 3/4, 1/2학기, 점수 9/10");
    expect(addMissingWeekdays("답 2/2, 제출 5/5", FRI).text).toBe("답 2/2, 제출 5/5"); // 두 수가 같아도 분수(#2754)
  });

  test("앞뒤가 세는 말이면 날짜로 읽지 않는다 — 두 수가 날짜처럼 보여도(「답 12/12」는 12월 12일이 아니다 #2754)", () => {
    for (const text of ["답 12/12", "제출 12/15", "응답: 12/14", "출석 12/13 확인", "12/15건 처리", "12/14장 인쇄", "answered 12/12", "Responses: 12/15", "12/15 submitted", "12/14 students done"]) {
      expect(addMissingWeekdays(text, FRI).text).toBe(text);
    }
    // 날짜는 그대로 요일이 붙는다: 앞말이 세는 말이 아니거나, 세는 말이어도 뒤에 날짜 말이 온다
    expect(addMissingWeekdays("다음 회의 12/16", FRI).text).toBe("다음 회의 12/16(수)");
    expect(addMissingWeekdays("제출 12/15까지", FRI).text).toBe("제출 12/15(화)까지");
    expect(addMissingWeekdays("제출 12/15 17:00", FRI).text).toBe("제출 12/15(화) 17:00");
    expect(addMissingWeekdays("submitted by 12/15", FRI).text).toBe("submitted by 12/15(화)");
    // 해·월·일을 적은 날짜는 앞말과 상관없다
    expect(addMissingWeekdays("제출 12월 15일", FRI).text).toBe("제출 12월 15일(화)");
  });

  test("날짜 글의 M/D는 분수·먼 날짜로 두지 않는다(2026-12-11 4차 측정: 회의록 1/30·1/10만 요일 빠짐)", () => {
    const minutes = "회의 12/9(수)\n졸업식 1/30 10:00 강당\n앨범 1/10까지 확정\n다음 회의 12/16";
    expect(addMissingWeekdays(minutes, FRI).text).toBe(
      "회의 12/9(수)\n졸업식 1/30(토) 10:00 강당\n앨범 1/10(일)까지 확정\n다음 회의 12/16(수)"
    );
    // 날짜가 있는 글에서도 뒤에 날짜 말이 없는 분수는 그대로.
    expect(addMissingWeekdays("12/9(수) 출석 3/4", FRI).text).toBe("12/9(수) 출석 3/4");
  });
});

describe("괄호 없이 쓴 요일(2026-12-11 4차 측정: '12/7(월) 월~', '12/12(토), 토', '월요일 12/7(월)')", () => {
  const now = new Date("2026-12-11T03:00:00Z");
  test("날짜 앞뒤에 요일이 이미 있으면 붙이지 않는다", () => {
    expect(addMissingWeekdays("12/7 월~12/13 일", now).text).toBe("12/7 월~12/13 일");
    expect(addMissingWeekdays("12/12, 토 오전", now).text).toBe("12/12, 토 오전");
    expect(addMissingWeekdays("월요일 12/7 회의", now).text).toBe("월요일 12/7 회의");
    expect(addMissingWeekdays("12월 14일 월 정기회의", now).text).toBe("12월 14일 월 정기회의");
  });
  test("요일 글자로 시작하는 다른 낱말 앞에는 그대로 붙인다", () => {
    expect(addMissingWeekdays("12/15 수업 공개", now).text).toBe("12/15(화) 수업 공개");
    expect(addMissingWeekdays("12월 14일 일정", now).text).toBe("12월 14일(월) 일정");
  });
});


describe("올해가 아닌 날짜에 해 붙이기(2026-12-11 6차 측정: 회의록 1/30 연도가 실행마다 빠졌다 붙었다 함)", () => {
  test("다음 해 날짜에만 해를 붙이고 올해 날짜·이미 해가 있는 날짜는 그대로", () => {
    expect(yearOnOtherYearDates("일시 12/9(수), 졸업식 1/30(토) 10시, 앨범 1/10(일)까지", NOW)).toEqual({
      text: "일시 12/9(수), 졸업식 2027. 1. 30.(토) 10시, 앨범 2027. 1. 10.(일)까지",
      added: 2,
    });
    expect(yearOnOtherYearDates("1월 30일(토) 졸업식, 12월 16일(수) 회의", NOW).text).toBe(
      "2027년 1월 30일(토) 졸업식, 12월 16일(수) 회의"
    );
    expect(yearOnOtherYearDates("2027년 1월 30일(토)", NOW).added).toBe(0);
    expect(yearOnOtherYearDates("2027. 1. 30.(토)", NOW).added).toBe(0);
  });

  test("앞에서 같은 해를 밝혔으면 또 붙이지 않는다(2026-12-29 ch-36a: 한 주 점검표 머리글이 늘어남)", () => {
    const week = "점검 주: 2027년 5월 3일(월) ~ 5월 7일(금)\n| 항목 | 5/3(월) | 5/4(화) |";
    expect(yearOnOtherYearDates(week, NOW)).toEqual({ text: week, added: 0 });
    expect(yearOnOtherYearDates("2026년 12월 9일(수) 회의. 졸업식 1월 30일(토)", NOW).text).toContain("2027년 1월 30일(토)");
  });

  test("표의 옆 칸이 요일이면 날짜 칸에 요일을 붙이지 않는다(2026-12-29 ch-35a 당번표)", () => {
    const table = "| 날짜 | 요일 | 당번 |\n|---|---|---|\n| 12/14 | 월 | 가람 |\n| 화 | 12/15 | 누리 |";
    expect(addMissingWeekdays(table, NOW)).toEqual({ text: table, added: 0 });
    expect(addMissingWeekdays("| 날짜 | 당번 |\n|---|---|\n| 12/14 | 가람 |", NOW).text).toContain("12/14(월)");
  });

  test("붙인 날짜도 요일을 다시 맞출 수 있다", () => {
    const { text } = yearOnOtherYearDates("1/30(토)", NOW);
    expect(fixWrongWeekdays(text, NOW)).toEqual({ text, fixed: 0 });
  });
});

describe("기록 문서 날짜(2026-12-11 8차: 회의록 날짜의 해가 빠지고 꼴 세 가지가 섞임)", () => {
  const { recordDates } = require("../koDates.js");
  const now = new Date("2026-12-11T03:00:00Z");
  test("올해 날짜에도 해를 적고 한 꼴로 맞춘다", () => {
    const text = "일시: 12/9(수) 15:00\n다음 회의: 12월 16일 수요일\n기한: 2026-12-18(금)";
    expect(recordDates(text, now).text).toBe(
      "일시: 2026년 12월 9일(수) 15:00\n다음 회의: 2026년 12월 16일(수)\n기한: 2026년 12월 18일(금)"
    );
  });
  test("이미 맞는 꼴은 그대로", () => {
    const text = "일시: 2026년 12월 9일(수)";
    expect(recordDates(text, now)).toEqual({ text, changed: 0 });
  });
  test("모델이 상대 말 뒤에 직접 쓴 날짜는 날짜만 남긴다(2026-12-12 실측: 날짜가 두 번 나옴)", () => {
    const sat = new Date("2026-12-11T17:40:00Z");
    expect(recordDates("일시: 오늘(2026년 12월 12일(토))", sat).text).toBe("일시: 2026년 12월 12일(토)");
    expect(recordDates("성적은 다음주 수요일인 **12월 16일(수)**까지", sat).text).toBe(
      "성적은 **2026년 12월 16일(수)**까지"
    );
  });
});

describe("날짜가 이미 적힌 상대 말", () => {
  test("'인'이나 굵게 표시 뒤에 날짜가 오면 다시 붙이지 않는다", () => {
    const sat = new Date("2026-12-11T17:40:00Z");
    const text = "다음주 수요일인 **12월 16일(수)**까지 입력";
    expect(anchorRelativeDates(text, { now: sat }).text).toBe(text);
  });
});

describe("상대 날짜 말 미리 계산과 붙여 쓴 날짜 맞추기", () => {
  // 2026-12-12(토) 01:23 KST
  const SAT = new Date("2026-12-11T16:23:00Z");

  test("요청 속 주+요일 말을 날짜로 알려 준다", () => {
    expect(relativeDatesNote(`학생이 보냈어\n"다음 주 월요일까지 내도 될까요?"`, SAT)).toMatch(/"다음 주 월요일" = 12월 14일\(월\)/);
    expect(relativeDatesNote("내일 수업 정리해 줘", SAT)).toBe("");
  });

  test("앞에 주를 말한 문장의 맨 요일도 같은 주로 읽는다(2026-12-12 하루 평가 8번: 목요일이 기말고사인 걸 놓침)", () => {
    const msg = `선생님01 선생님이 이렇게 물어보셨어. 바꿔도 될까?\n"선생님, 다음 주 화요일 5교시에 제가 출장이라서요. 혹시 화요일 5교시랑 목요일 3교시 수업 바꿔 주실 수 있을까요?"`;
    expect(inheritWeekWords("다음 주 화요일 5교시랑 목요일 3교시")).toBe("다음 주 화요일 5교시랑 다음 주 목요일 3교시");
    expect(mentionedDates(msg, SAT)).toEqual([Date.UTC(2026, 11, 15), Date.UTC(2026, 11, 17)]);
    expect(relativeDatesNote(msg, SAT)).toContain('"다음 주 목요일" = 12월 17일(목)');
    expect(inheritWeekWords("다음 주 화요일에 보고, 매주 목요일 회의")).toBe("다음 주 화요일에 보고, 매주 목요일 회의");
    expect(inheritWeekWords("다음 주 화요일이나 12월 17일 목요일")).toBe("다음 주 화요일이나 12월 17일 목요일");
    expect(inheritWeekWords("목요일 3교시 비어?")).toBe("목요일 3교시 비어?");
  });

  test("상대 날짜 말 바로 뒤에 다르게 적은 날짜를 고친다", () => {
    expect(fixRelativeDateMismatch("다음 주 월요일(12월 14일)인 12월 21일(월)까지 받아 주세요.", SAT).text).toBe(
      "다음 주 월요일인 12월 14일(월)까지 받아 주세요."
    );
    expect(fixRelativeDateMismatch("다음 주 월요일 12월 14일(월)까지", SAT).fixed).toBe(0);
    expect(fixRelativeDateMismatch("다음 주 월요일(12월 14일)인 12월 14일(월)까지 받아 주시길 권해요.", SAT).text).toBe(
      "다음 주 월요일인 12월 14일(월)까지 받아 주시길 권해요."
    );
    expect(fixRelativeDateMismatch("다음 주 월요일까지, 12월 21일에는", SAT).fixed).toBe(0);
  });
});

describe("셈 속의 분수는 날짜가 아니다(2026-12-26 teacher 측정)", () => {
  const at = new Date("2026-12-26T03:00:00Z");
  const polish = (text) => yearOnOtherYearDates(groundWeekdays(text, { now: at, insertMissing: true }).text, at).text;
  test.each([
    "7. (가) 병렬 합성 저항은 1/R = 1/4 + 1/12 = 4/12 = 1/3이므로 R = 3 옴입니다.",
    "1/12 + 1/4 = 1/3",
    "x = 1/12",
  ])("%s", (text) => expect(polish(text)).toBe(text));
  test("날짜는 그대로 요일과 해를 붙인다", () => {
    expect(polish("* 1/12 교사 회의")).toBe("* 2027. 1. 12.(화) 교사 회의");
    expect(polish("**1/12** 회의")).toContain("(화)");
    expect(polish("1/12까지 활동지 걷기")).toContain("(화)");
    expect(polish("1/12 - 1/15 상담 주간")).toContain("(화)");
  });
});

test("해 없는 날짜의 요일은 같은 글이나 요청에 해와 함께 적은 같은 날을 따른다", () => {
  const now = new Date("2026-12-26T03:00:00Z");
  const text = "2027. 7. 14.(수)부터입니다. 7월 14일(화)이 시작일인지, 7월 14일에 여는지 알려 주세요.";
  const out = groundWeekdays(text, { now, insertMissing: true }).text;
  expect(out).toBe("2027. 7. 14.(수)부터입니다. 7월 14일(수)이 시작일인지, 7월 14일(수)에 여는지 알려 주세요.");
  expect(groundWeekdays("7월 14일(화)에 시작합니다.", { now, said: "2027년 7월 14일 특강" }).text).toContain("(수)");
  expect(groundWeekdays("7월 14일(수)에 시작합니다.", { now }).text).toContain("(화)");
});

describe("사용자가 요일과 함께 준 날짜는 그 요일인 해다", () => {
  const winter = new Date("2026-12-27T01:00:00Z");
  const zone = "Asia/Seoul";
  const said = "10월 15일 금요일에 하는 축제 안내";
  test("12월에 말한 다음 해 10월의 요일을 지난 10월 요일로 바꾸지 않는다", () => {
    expect(groundWeekdays("축제는 10월 15일 금요일입니다", { now: winter, zone, said })).toMatchObject({ text: "축제는 10월 15일 금요일입니다", fixed: 0 });
    expect(groundWeekdays("축제는 10월 15일(목)입니다", { now: winter, zone, said }).text).toBe("축제는 10월 15일(금)입니다");
    expect(groundWeekdays("축제는 10월 15일입니다", { now: winter, zone, said, insertMissing: true }).text).toBe("축제는 10월 15일(금)입니다");
  });
  test("사용자가 말하지 않았거나 어느 해와도 맞지 않는 요일은 전과 같이 가까운 해로 맞춘다", () => {
    expect(groundWeekdays("축제는 10월 15일(금)입니다", { now: winter, zone }).text).toBe("축제는 10월 15일(목)입니다");
    expect(groundWeekdays("축제는 10월 15일(월)입니다", { now: winter, zone, said: "10월 15일 월요일 축제" }).text).toBe("축제는 10월 15일(목)입니다");
  });
  test("다가올 날의 요일을 잘못 적었으면 지난해로 보지 않고 요일을 고친다", () => {
    const eve = new Date("2026-12-24T03:00:00Z");
    expect(groundWeekdays("종업식은 12월 26일(금)입니다", { now: eve, zone, said: "12월 26일(금) 종업식 안내" }).text).toBe("종업식은 12월 26일(토)입니다");
  });
  test("사용자가 적은 요일로 해를 붙이고, 초안에만 있는 요일은 믿지 않는다", () => {
    expect(yearOnOtherYearDates("축제는 10월 15일(금)입니다", winter, zone, said).text).toBe("축제는 2027년 10월 15일(금)입니다");
    expect(yearOnOtherYearDates("축제는 10월 15일(금)입니다", winter, zone).text).toBe("축제는 10월 15일(금)입니다");
  });
});

test("달력은 해가 바뀌는 때에만 새해를 밝힌다(of-week-plan-real)", () => {
  const lines = (at) => calendarLines(new Date(at), { zone: "Asia/Seoul" });
  expect(lines("2026-12-28T00:30:00Z")).toContain("다음 주(일~토): 1/3(일) 1/4(월)");
  expect(lines("2026-12-28T00:30:00Z")).toContain("그다음 월요일: 1/11, 1/18\n1월은 2027년");
  expect(lines("2026-12-27T00:30:00Z")).toContain("1월은 2027년"); // 일요일
  for (const at of ["2026-10-12T00:30:00Z", "2027-01-04T00:30:00Z"]) expect(lines(at)).not.toContain("1월은");
});

test("점으로 적고 해가 없는 날짜도 날짜로 본다(회의록 할 일 표의 「1. 6.(수)」)", () => {
  const { recordDates, yearOnOtherYearDates, fixWrongWeekdays } = require("../koDates.js");
  const now = new Date("2026-12-31T05:00:00Z");
  expect(recordDates("| 책 목록 | 1. 6.(수) |", now).text).toBe("| 책 목록 | 2027년 1월 6일(수) |");
  expect(yearOnOtherYearDates("- 1. 6.(수)까지", now).text).toBe("- 2027. 1. 6.(수)까지");
  expect(yearOnOtherYearDates("기간: 2027. 1. 5.(화) ~ 1. 8.(금)", now).text).toBe("기간: 2027. 1. 5.(화) ~ 1. 8.(금)");
  for (const kept of ["27. 1. 5.(화)", "2027. 1. 5.(화)", "올해 12. 30.(수)"]) expect(yearOnOtherYearDates(kept, now).text).toBe(kept);
  expect(fixWrongWeekdays("2. 12/30(수)", now).text).toBe("2. 12/30(수)");
});
