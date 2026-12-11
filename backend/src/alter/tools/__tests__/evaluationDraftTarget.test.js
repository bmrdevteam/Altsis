/**
 * 평가 화면 밖에서 수업 평가 초안의 수업·항목 고르기(2026-12-11 하루 평가: 세특 초안이 화면 없다며 거절됨).
 */
import { matchCourse, pickTargetLabels, wantsRewrite } from "../lib/evaluationDraftTarget.js";
import { isCourseEvaluationDraft } from "../../skills/intent.js";

const courses = [
  { _id: "a", classTitle: "과학" },
  { _id: "b", classTitle: "2학년 과학" },
  { _id: "c", classTitle: "1학년 과학" },
  { _id: "d", classTitle: "국어" },
];

describe("수업 고르기", () => {
  test("더 구체적인 이름을 고름", () => {
    expect(matchCourse(courses, "2학년 과학 세특 비어 있는 학생 초안 만들어 줘").course._id).toBe("b");
  });
  test("낱말 순서가 달라도", () => {
    expect(matchCourse([{ _id: "x", classTitle: "과학(2학년)" }, { _id: "y", classTitle: "국어" }], "2학년 과학 세특").course._id).toBe("x");
  });
  test("모호하면 후보를 돌려줌", () => {
    expect(matchCourse([{ _id: "1", classTitle: "과학 A" }, { _id: "2", classTitle: "과학 B" }], "과학 세특 초안").ambiguous).toHaveLength(2);
  });
  test("수업이 하나뿐이면 그 수업", () => {
    expect(matchCourse([{ _id: "only", classTitle: "음악" }], "세특 초안 만들어 줘").course._id).toBe("only");
  });
  test("모델이 넘긴 이름이 우선", () => {
    expect(matchCourse(courses, "세특 초안", "1학년 과학").course._id).toBe("c");
    expect(matchCourse(courses, "세특 초안", "체육").none).toBe(true);
  });
});

describe("항목 고르기", () => {
  const labels = ["수행평가", "세부 능력 및 특기 사항", "멘토평가", "평가의견"];
  test("세특 줄임말", () => {
    expect(pickTargetLabels(labels, "2학년 과학 세특 비어 있는 학생 초안 만들어 줘")).toEqual(["세부 능력 및 특기 사항"]);
  });
  test("항목 이름 그대로·앞부분", () => {
    expect(pickTargetLabels(labels, "수행평가가 빈 학생 초안")).toEqual(["수행평가"]);
    expect(pickTargetLabels(labels, "멘토 평가 초안 써 줘")).toEqual(["멘토평가"]);
  });
  test("평가 초안이라고만 하면 비워 둠(교사 항목 전체)", () => {
    expect(pickTargetLabels(labels, "과학 평가 초안 만들어 줘")).toEqual([]);
  });
  test("다시 쓰기", () => {
    expect(wantsRewrite("세특 다시 써 줘")).toBe(true);
    expect(wantsRewrite("세특 초안 만들어 줘")).toBe(false);
  });
});

describe("수업 평가 초안 요청", () => {
  test("세특·평가 초안", () => {
    expect(isCourseEvaluationDraft("2학년 과학 세특 비어 있는 학생 초안 만들어 줘")).toBe(true);
    expect(isCourseEvaluationDraft("멘토평가 써 줘")).toBe(true);
    expect(isCourseEvaluationDraft("홍길동 채점 초안")).toBe(false);
    expect(isCourseEvaluationDraft("세특 몇 명 비었어?")).toBe(false);
  });
});
