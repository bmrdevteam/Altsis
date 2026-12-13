import { draftFlags, emptySections, hasDraftFlags, holeLines, unsourcedFacts } from "../draftChecks.js";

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
});
