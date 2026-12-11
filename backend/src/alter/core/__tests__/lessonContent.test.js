import { docNote, docSpec, instructionLeaks } from "../docContracts.js";

describe("수업 계획안 내용(2026-12-11 하루 평가 9번: 개념·예시 없는 토의 틀, 모델 규칙이 유의점으로 샘)", () => {
  test("쓰기 전 안내에 내용 항목과 교과 지식 범위가 들어간다", () => {
    const note = docNote("2학년 과학 8차시 생물 다양성 보전 수업 계획안 만들어 줘");
    expect(note).toMatch(/수업 계획안/);
    expect(note).toMatch(/핵심 개념과 실제 예시/);
    expect(note).toMatch(/발문과 예상 답/);
    expect(note).toMatch(/교과 지식은 써도 됩니다/);
  });

  test("쓰라는 말이 없거나 짧게 쓰라는 요청이면 안내하지 않는다", () => {
    expect(docNote("수업 계획안은 어디서 봐?")).toBe("");
    expect(docNote("수업 계획안 한 줄로 써 줘")).toBe("");
    expect(docNote("가정통신문 만들어 줘")).not.toMatch(/교과 지식/);
  });

  test("개념과 발문이 없으면 빠진 항목으로 잡힌다", () => {
    const spec = docSpec({ request: "수업 계획안 만들어 줘", content: "## 학습 목표\n도입 전개 정리" });
    expect(spec.missing).toEqual(expect.arrayContaining(["핵심 개념과 실제 예시", "발문과 예상 답"]));
  });

  test("AI용 지시 문장을 찾는다", () => {
    const text = [
      "## 유의점",
      "- 관찰 결과에 없는 내용을 사실처럼 단정하지 않고 근거를 들어 말하게 한다.",
      "- 특정 생물·장소의 상태를 추측하지 않도록 한다.",
      "- 학생이 근거를 들어 주장하도록 지도한다.",
    ].join("\n");
    expect(instructionLeaks(text)).toEqual([
      "관찰 결과에 없는 내용을 사실처럼 단정하지 않고 근거를 들어 말하게 한다.",
      "특정 생물·장소의 상태를 추측하지 않도록 한다.",
    ]);
  });
});
