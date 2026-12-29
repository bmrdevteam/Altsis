import { draftFlags, droppedGivenValues, emptySections, hasDraftFlags, holeLines, timeKeysIn, unsourcedFacts } from "../draftChecks.js";

describe("초안 정적 검사(이음오피스 7)", () => {
  test("요청·자료에 없는 날짜·시각·전화·금액·인원을 찾는다", () => {
    const text = "12월 22일 오후 3시에 상담합니다. 문의 02-123-4567, 참가비 5,000원, 정원 30명.";
    expect(unsourcedFacts(text, ["상담 안내문 써 줘"])).toEqual(["12월 22일", "오후 3시", "02-123-4567", "5,000원", "30명"]);
  });

  test("다르게 쓴 같은 날짜·시각은 근거가 있는 것으로 본다", () => {
    const text = "12월 14일(월) 16시 50분, 오후 4시 50분, 12/14";
    expect(unsourcedFacts(text, ['get_calendar: {"summary":"12월 14일 16:50 학부모 상담"}'])).toEqual([]);
    expect(unsourcedFacts("오후 4시에 모입니다.", ["4시에 모이자고 써 줘"])).toEqual([]);
  });

  test("내용 대신 남긴 자리와 빈 칸을 찾는다", () => {
    expect(holeLines("장소: 추후 안내\n담당: [이름 입력]\n시간: 10시")).toEqual(["장소: 추후 안내", "담당: [이름 입력]"]);
    expect(emptySections("## 목표\n\n## 흐름\n- 도입\n## 평가\n")).toEqual(["목표", "평가"]);
    expect(emptySections("## 흐름\n### 도입\n관찰")).toEqual([]);
  });

  test("깨끗한 초안은 플래그가 없다", () => {
    const flags = draftFlags({ text: "## 안내\n12월 14일 16:50에 상담합니다.", sources: ["12월 14일 16:50 상담 안내 써 줘"] });
    expect(flags).toEqual({ unsourced: [], holes: [], empty: [] });
    expect(hasDraftFlags(flags)).toBe(false);
  });

  test("영어 시각도 같은 시각으로 읽는다(기준선 10회차 doc-english-notice)", () => {
    expect(timeKeysIn("at 1 pm")).toEqual(timeKeysIn("13시"));
    expect(unsourcedFacts("The meeting starts at 1:00 PM.", ["meeting at 1 pm"])).toEqual([]);
  });

  test("요청이 준 시각·날짜를 검토가 지우면 알아챈다", () => {
    const request = "Write a notice: parent meeting on 12/22 at 1 pm.";
    const before = "The parent meeting is on December 22 at 1 pm.";
    expect(droppedGivenValues({ request, before, after: "The parent meeting is on December 22 (추후 안내)." }).length).toBeGreaterThan(0);
    expect(droppedGivenValues({ request, before, after: "The parent meeting will be held on December 22 at 1 pm." })).toEqual([]);
  });

  test("근거가 단위 없이 숫자만 준 금액·인원은 쉼표·단위가 달라도 근거가 있다(2026-12-21 sk-resp-refine)", () => {
    expect(unsourcedFacts("금액은 225,000원이고 15권을 삽니다.", ["| 본문 |\n수업 교재 15권\n\n금액: 225000"])).toEqual([]);
    expect(unsourcedFacts("정원 120명", ['{"capacity":120}'])).toEqual([]);
    // 작은 수는 날짜·시각 숫자와 우연히 같을 수 있어 단위까지 같아야 한다.
    expect(unsourcedFacts("정원 30명", ["12월 30일 회의"])).toEqual(["30명"]);
    expect(unsourcedFacts("참가비 5,000원", ["금액: 50000"])).toEqual(["5,000원"]);
  });
});
