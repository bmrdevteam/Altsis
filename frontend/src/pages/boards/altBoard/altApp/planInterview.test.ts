import { BUILD_ANSWER, CONTINUE_ANSWER, CUSTOM_ANSWER, choiceView } from "./planInterview";

describe("계획 인터뷰 선택지", () => {
  test("선택지가 있을 때만 보여주고 직접 입력을 붙인다", () => {
    expect(choiceView(null)).toBeNull();
    expect(choiceView({ question: "어떤 일을 돕는 앱인가요?", options: [] })).toBeNull();
    expect(choiceView({ question: "하나만", options: ["학생"] })).toBeNull();
    const view = choiceView({
      question: "누가 주로 쓰나요?",
      options: ["학생", "선생님", "학생과 선생님"],
      multi: false,
    });
    expect(view?.options).toEqual(["학생", "선생님", "학생과 선생님"]);
    expect(view?.custom).toBe(true);
    expect(view?.multi).toBe(false);
    expect(CUSTOM_ANSWER).toBe("직접 입력");
  });

  test("여러 개를 고를 수 있고, 만들 준비가 되면 확인 둘만 남긴다", () => {
    const many = choiceView({
      question: "무엇을 남길까요?",
      options: ["제목", "쓴 사람", "느낀 점", "읽은 날짜"],
      multi: true,
    });
    expect(many?.multi).toBe(true);
    expect(many?.options).toHaveLength(4);
    const ready = choiceView({
      readyToBuild: true,
      options: ["안 1", "안 2", "안 3"],
      question: "고르세요",
    });
    expect(ready).toEqual({
      options: [BUILD_ANSWER, CONTINUE_ANSWER],
      multi: false,
      custom: false,
      confirm: true,
    });
  });
});