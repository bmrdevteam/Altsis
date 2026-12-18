import {
  createThinkingLog,
  normalizeThinking,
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
    expect(log.list()).toEqual(["설정 확인 중...", "명단 조회 중…", "명단: 3명"]);
  });
});
