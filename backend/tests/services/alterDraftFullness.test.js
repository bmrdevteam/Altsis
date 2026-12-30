import { readFileSync } from "fs";
import { join } from "path";
import { activityFullnessRules, inferActivityFormType } from "../../src/services/aiSkills.js";
import { parseReview } from "../../src/alter/agent/reviewDraft.js";

describe("초안 충실도 (2026-12-10: 활동·문서가 제목만 있는 빈 양식으로 나옴)", () => {
  test("교사가 말한 구성이 먼저이고, 빈 칸 양식은 실패로 본다", () => {
    for (const type of ["general", "survey"]) {
      const rules = activityFullnessRules(type);
      expect(rules).toContain("그대로 따르세요");
      expect(rules).toContain("빈 칸 양식은 실패");
      expect(rules).toContain("지어내지 말고"); // 견본이 있는 형태는 빈 칸 대신 그 항목을 두지 않는다(activityExemplars.test.js)
    }
  });

  test("수업 활동에는 안내·탐구 흐름을, 설문·신청·퀴즈에는 수업 안내를 넣지 않게 한다", () => {
    expect(activityFullnessRules("general")).toContain("준비물");
    expect(activityFullnessRules("general")).toContain("해당하지 않는 소제목은 빼세요");
    for (const type of ["survey", "application", "quiz", "checklist"]) {
      const rules = activityFullnessRules(type);
      expect(rules).toContain("수업 안내는 넣지 마세요");
      expect(rules).not.toContain("탐구·실험");
    }
  });

  test("채팅 요청 말로 활동 형태를 짐작한다", () => {
    expect(inferActivityFormType("학부모 만족도 설문 만들어 줘")).toBe("survey");
    expect(inferActivityFormType("체험학습 참가 신청서 활동 만들어 줘")).toBe("application");
    expect(inferActivityFormType("분수 확인 문제 퀴즈 만들어 줘")).toBe("quiz");
    expect(inferActivityFormType("상태 변화 객관식 문제 4개 내 줘")).toBe("quiz");
    expect(inferActivityFormType("급식 만족도 설문을 객관식으로 만들어 줘")).toBe("survey");
    expect(inferActivityFormType("발표 수행평가 활동 만들어 줘")).toBe("assessment");
    expect(inferActivityFormType("지역 문제를 조사해서 쓰는 보고서 수행평가 만들어 줘")).toBe("assessment");
    expect(inferActivityFormType("희망 과목 수요 조사 만들어 줘")).toBe("survey");
    expect(inferActivityFormType("풍선 로켓 실험 활동 만들어 줘")).toBeNull();
  });

  test("예시 형식이 특정 활동 내용이나 '짧은 설명'으로 모델을 이끌지 않는다", () => {
    const src = readFileSync(join(process.cwd(), "src/services/aiSkills.js"), "utf8");
    expect(src).not.toContain('"description": "짧은 설명"');
    expect(src).toContain("필요 없으면 이 필드를 빼세요");
    expect(src).toContain('${writeMode === "refine" ? "" : activityFullnessRules(formType) + activityExemplarNote(formType)}');
  });

  test("자체 검토는 빈약한 본문을 보완해 늘린 결과를 받아들인다", () => {
    const base = "가".repeat(200);
    const longer = "나".repeat(700);
    expect(parseReview(JSON.stringify({ fixes: 3, content: longer }), base)?.content).toBe(longer);
    expect(parseReview(JSON.stringify({ fixes: 3, content: "다".repeat(2000) }), base)).toBeNull();
  });
});
