import { evaluationNamesIn, evaluationTermNote } from "../schoolVocabulary.js";

const season = {
  formEvaluation: [
    { label: "수행평가" },
    { label: "세부 능력 및 특기 사항" },
    { label: "점수" },
  ],
  subjects: { data: [["과학", "2학년 과학"]] },
};

describe("학교 평가 항목 이름", () => {
  test("말에 있는 평가 항목 이름과 줄여 부른 세특을 찾는다", () => {
    expect(evaluationNamesIn("2학년 과학 수행평가 채점 좀 도와줘", season)).toEqual(["수행평가"]);
    expect(evaluationNamesIn("세특 비어 있는 학생", season)).toEqual(["세부 능력 및 특기 사항"]);
    expect(evaluationNamesIn("세특 쓰고 또 세특", season)).toEqual(["세부 능력 및 특기 사항"]);
    // 두 글자 항목 이름은 흔한 말과 겹쳐 세지 않는다.
    expect(evaluationNamesIn("퀴즈 점수 알려 줘", season)).toEqual([]);
    expect(evaluationNamesIn("수행평가", {})).toEqual([]);
  });

  test("평가 항목으로 물으면 수업 평가를 가리킨다는 사실을 턴 앞에 둔다", () => {
    const note = evaluationTermNote("2학년 과학 수행평가 아직 채점 안 한 학생 보여 줘", season);
    expect(note).toContain("「수행평가」");
    expect(note).toContain("get_course_evaluations");
    expect(note).toContain("grade_responses");
    expect(evaluationTermNote("광합성 퀴즈 채점해 줘", season)).toBe("");
  });
});
