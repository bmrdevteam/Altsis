import { readFileSync } from "fs";
import { join } from "path";
import { ACTIVITY_FULLNESS_RULES } from "../../src/services/aiSkills.js";
import { parseReview } from "../../src/alter/agent/reviewDraft.js";

describe("초안 충실도 (2026-12-10: 활동·문서가 제목만 있는 빈 양식으로 나옴)", () => {
  test("새 활동 지침은 안내 필드·구체 질문·탐구 흐름을 요구한다", () => {
    expect(ACTIVITY_FULLNESS_RULES).toContain("빈 칸 양식은 실패");
    expect(ACTIVITY_FULLNESS_RULES).toContain("준비물");
    expect(ACTIVITY_FULLNESS_RULES).toContain("구체적인 질문");
    expect(ACTIVITY_FULLNESS_RULES).toContain("(선생님이 채움)");
  });

  test("활동 초안 예시 형식이 '짧은 설명'·빈 안내로 모델을 이끌지 않는다", () => {
    const src = readFileSync(join(process.cwd(), "src/services/aiSkills.js"), "utf8");
    expect(src).not.toContain('"description": "짧은 설명"');
    expect(src).toContain("${writeMode === \"refine\" ? \"\" : ACTIVITY_FULLNESS_RULES}");
  });

  test("자체 검토는 빈약한 본문을 보완해 늘린 결과를 받아들인다", () => {
    const base = "가".repeat(200);
    const longer = "나".repeat(700);
    expect(parseReview(JSON.stringify({ fixes: 3, content: longer }), base)?.content).toBe(longer);
    expect(parseReview(JSON.stringify({ fixes: 3, content: "다".repeat(2000) }), base)).toBeNull();
  });
});
