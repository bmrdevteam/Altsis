/**
 * 쓰기 도구가 "그 학생들"을 풀 수 있게 서버가 넘기는 앞 답(2026-12-11 하루 평가).
 */
import { lastAssistantText } from "../runAlterAgent.js";

const prior = "2학년 과학 수행평가가 비어 있는 학생은 홍길동03, 홍길동06, 홍길동08입니다.";

describe("앞 답 꺼내기", () => {
  test("마지막 assistant 글", () => {
    expect(
      lastAssistantText([
        { role: "user", content: "누구야?" },
        { role: "assistant", content: prior },
        { role: "user", content: "그 학생들한테 보내 줘" },
      ])
    ).toBe(prior);
    expect(lastAssistantText(null)).toBe("");
  });
});
