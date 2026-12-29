import {
  createThinkingLog,
  foldStep,
  normalizeThinking,
  stepItem,
  stepText,
  THINKING_MAX_CHARS,
  THINKING_MAX_STEPS,
  toolStepText,
} from "../thinkingSteps.js";

describe("생각 과정 단계 문구", () => {
  test("도구 이벤트는 화면과 같은 문구가 된다", () => {
    expect(toolStepText({ label: "학생 명단", status: "running" })).toBe("학생 명단 조회 중…");
    expect(toolStepText({ label: "양식", status: "running", activity: "초안 준비 중" })).toBe("초안 준비 중…");
    expect(toolStepText({ label: "학생 명단", status: "done", summary: "12명" })).toBe("학생 명단: 12명");
    expect(toolStepText({ name: "search", status: "done" })).toBe("search 완료");
    expect(toolStepText({ label: "일정", status: "error" })).toBe("일정 실패");
    expect(toolStepText({ label: "일정" })).toBe("");
  });

  test("step·tool만 단계 줄이고 나머지 이벤트는 빈 문자열", () => {
    expect(stepText("step", { message: " 설정 확인 중... " })).toBe("설정 확인 중...");
    expect(stepText("tool", { label: "명단", status: "done" })).toBe("명단 완료");
    expect(stepText("done", { text: "답" })).toBe("");
    expect(stepText("conversation", { conversationId: "c1" })).toBe("");
  });

  test("저장 목록은 빈 줄·연달은 같은 줄을 빼고 길이와 줄 수를 묶는다", () => {
    expect(normalizeThinking(["a", "a", " ", "b", "a"])).toEqual(["a", "b", "a"]);
    expect(normalizeThinking(null)).toEqual([]);
    expect(normalizeThinking(["x".repeat(500)])[0]).toHaveLength(THINKING_MAX_CHARS);
    const many = Array.from({ length: THINKING_MAX_STEPS + 5 }, (_, i) => `단계 ${i + 1}`);
    const kept = normalizeThinking(many);
    expect(kept).toHaveLength(THINKING_MAX_STEPS);
    expect(kept[kept.length - 1]).toBe(`단계 ${THINKING_MAX_STEPS + 5}`);
  });

  test("턴 기록은 보낸 단계 줄을 순서대로 모은다", () => {
    const log = createThinkingLog();
    expect(log.record("step", { message: "설정 확인 중..." })).toBe("설정 확인 중...");
    log.record("tool", { label: "명단", status: "running" });
    log.record("tool", { label: "명단", status: "done", summary: "3명" });
    log.record("done", {});
    // 결과 줄이 같은 도구의 진행 중 줄 자리를 바꾼다.
    expect(log.list()).toEqual(["설정 확인 중...", "명단: 3명"]);
  });
});

describe("생각 과정 줄 합치기(한 단계는 한 줄)", () => {
  const run = (events) => {
    const log = createThinkingLog();
    for (const [event, data] of events) log.record(event, data);
    return log.list();
  };

  test("도구 결과 줄이 같은 도구의 진행 중 줄 자리를 바꾼다(한 단계는 한 줄)", () => {
    expect(
      run([
        ["step", { message: "설정 확인 중...", transient: true }],
        ["step", { message: "요청을 확인하는 중...", transient: true }],
        ["tool", { name: "open_toolkit", label: "업무 도구 열기", status: "running", activity: "업무 도구 여는 중" }],
        ["tool", { name: "open_toolkit", label: "업무 도구 열기", status: "done", summary: "「일정」 도구를 열었습니다." }],
        ["tool", { name: "open_toolkit", label: "업무 도구 열기", status: "running", activity: "업무 도구 여는 중" }],
        ["tool", { name: "open_toolkit", label: "업무 도구 열기", status: "done", summary: "「수업 운영」 도구를 열었습니다." }],
        ["tool", { name: "write_document", label: "문서 작성", status: "running", activity: "문서 작성 확인 중" }],
        ["tool", { name: "write_document", label: "문서 작성", status: "error", summary: "만들지 못했습니다" }],
      ])
    ).toEqual([
      "업무 도구 열기: 「일정」 도구를 열었습니다.",
      "업무 도구 열기: 「수업 운영」 도구를 열었습니다.",
      "문서 작성: 만들지 못했습니다",
    ]);
  });

  test("함께 부른 도구는 각자 자기 진행 중 줄을 바꾼다", () => {
    expect(
      run([
        ["tool", { name: "a", label: "가", status: "running" }],
        ["tool", { name: "b", label: "나", status: "running" }],
        ["tool", { name: "b", label: "나", status: "done", summary: "2건" }],
        ["tool", { name: "a", label: "가", status: "done", summary: "1건" }],
      ])
    ).toEqual(["가: 1건", "나: 2건"]);
  });

  test("잠깐 줄 표시가 없는 단계 메시지는 남고, 끝난 줄 없이 멈춘 진행 중 줄도 남는다", () => {
    expect(
      run([
        ["step", { message: "검색 SQL을 작성하는 중..." }],
        ["step", { message: "검색 결과를 정리하는 중..." }],
        ["tool", { name: "a", label: "가", status: "running" }],
      ])
    ).toEqual(["검색 SQL을 작성하는 중...", "검색 결과를 정리하는 중...", "가 조회 중…"]);
  });

  test("잠깐 줄만 있던 턴은 생각 과정을 남기지 않는다", () => {
    expect(run([["step", { message: "설정 확인 중...", transient: true }]])).toEqual([]);
  });

  test("결과 줄은 이미 끝난 같은 도구 줄을 바꾸지 않는다", () => {
    const first = stepItem("tool", { name: "a", label: "가", status: "done", summary: "이미 확인함" });
    const second = stepItem("tool", { name: "a", label: "가", status: "done", summary: "1건" });
    expect(foldStep(foldStep([], first), second).map((item) => item.text)).toEqual(["가: 이미 확인함", "가: 1건"]);
  });
});
