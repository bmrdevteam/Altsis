import { inferFormDraftType, resolveFormDraftType } from "../../src/services/formDraft.js";

describe("채팅 양식 요청의 종류 짐작 (2026-12-10: 그래프 요청이 시간표로)", () => {
  test("그래프·성적 출력 요청은 출력 양식이다", () => {
    expect(inferFormDraftType("방사형 그래프로 국영수사과에 대한 성적을 뽑는 양식 만드세요")).toBe("print");
    expect(inferFormDraftType("학기말 성적 통지표 양식 만들어 줘")).toBe("print");
    expect(inferFormDraftType("시간표 출력 양식에 막대 그래프 넣어 줘")).toBe("print");
  });

  test("시간표·강의계획서는 그 종류로, 모르면 기존 기본값(시간표)", () => {
    expect(inferFormDraftType("2학기 시간표 양식 만들어 줘")).toBe("timetable");
    expect(inferFormDraftType("강의계획서 양식 만들어 줘")).toBe("syllabus");
    expect(inferFormDraftType("양식 만들어 줘")).toBeNull();
    expect(resolveFormDraftType(inferFormDraftType("양식 만들어 줘"))).toBe("timetable");
  });
});
