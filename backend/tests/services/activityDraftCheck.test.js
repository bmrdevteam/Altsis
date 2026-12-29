import {
  activityDraftProblems,
  activityRepairRequest,
  duplicateQuestions,
  mixedScales,
} from "../../src/services/activityDraftCheck.js";
import { activityFullnessRules } from "../../src/services/aiSkills.js";

const likert = ["매우 그렇다", "그렇다", "보통", "그렇지 않다", "전혀 그렇지 않다"];
const field = (label, options = likert, type = "radio") => ({ label, type, options, permission: "respondent" });

// 2026-12-11 실측 학부모 만족도 설문(1번과 6번이 같은 '전반 만족' 문항).
const measured = {
  fields: [
    { label: "안내", type: "content", permission: "respondent" },
    field("자녀의 학교생활과 교육활동에 전반적으로 만족한다"),
    field("학교의 교육활동이 자녀의 성장과 배움에 도움이 된다"),
    field("학교는 교육활동과 주요 사항을 적절히 안내한다"),
    field("학교는 학부모 의견과 문의에 적절히 응답한다"),
    field("자녀가 학교에서 존중받고 안전하게 생활한다"),
    field("학교 교육활동에 대한 전반적인 만족도", ["매우 만족", "만족", "보통", "불만족", "매우 불만족"]),
    { label: "자유 의견", type: "textarea", permission: "respondent" },
  ],
};

describe("활동 초안 점검", () => {
  test("실측 설문의 겹친 '전반 만족' 문항과 섞인 척도를 찾는다", () => {
    expect(duplicateQuestions(measured)).toHaveLength(1);
    expect(mixedScales(measured)).toHaveLength(2);
    const request = activityRepairRequest(measured, "survey");
    expect(request).toContain("전반적인 만족도");
    expect(request).toContain("<<<JSON>>>");
  });

  test("서로 다른 영역을 묻는 설문은 고칠 것이 없다", () => {
    const clean = { fields: measured.fields.filter((_, i) => i !== 6) };
    expect(activityDraftProblems(clean, "survey")).toEqual([]);
    expect(activityRepairRequest(clean, "survey")).toBe("");
  });

  test("설문이 아니면 보지 않는다", () => {
    expect(activityDraftProblems(measured, "quiz")).toEqual([]);
  });

  test("설문 충실도 기준에 영역 고르게·전반 만족 하나 규칙이 들어간다", () => {
    const rules = activityFullnessRules("survey");
    expect(rules).toContain("'전반 만족' 문항은 하나만");
    expect(activityFullnessRules("quiz")).not.toContain("전반 만족");
  });
});
