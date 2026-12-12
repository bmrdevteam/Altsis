import { requiredReads } from "../requiredReads.js";

const season = { formEvaluation: [{ label: "수행평가" }], subjects: { data: [["과학", "2학년 과학"]] } };
const all = ["get_course_evaluations", "grade_responses"];

describe("답하기 전에 꼭 볼 도구(2026-12-12 햇살중: 채점 요청에 채점 도구를 안 부르고 끝남)", () => {
  test("수업 평가 항목과 채점 요청이 함께면 둘 다 본다", () => {
    expect(requiredReads({ message: "2학년 과학 수행평가 채점 좀 도와줘", season, toolNames: all }).map((r) => r.tool)).toEqual([
      "get_course_evaluations",
      "grade_responses",
    ]);
  });

  test("채점 요청은 채점 도구를 본다", () => {
    expect(requiredReads({ message: "광합성 퀴즈 채점해 줘", season, toolNames: all })).toEqual([
      { tool: "grade_responses", why: "채점 요청이라 채점할 평가 활동과 학생 답이 있는지 봐야 합니다" },
    ]);
  });

  test("실리지 않은 도구·학생·위치를 묻는 말·예약은 걸지 않는다", () => {
    expect(requiredReads({ message: "퀴즈 채점해 줘", season, toolNames: ["get_course_evaluations"] })).toEqual([]);
    expect(requiredReads({ message: "수행평가 채점해 줘", season, toolNames: all, student: true })).toEqual([]);
    expect(requiredReads({ message: "채점은 어디서 해?", season, toolNames: all })).toEqual([]);
    expect(requiredReads({ message: "채점 예약해 줘", season, toolNames: all })).toEqual([]);
    expect(requiredReads({ message: "오늘 할 일 알려 줘", season, toolNames: all })).toEqual([]);
  });
});
