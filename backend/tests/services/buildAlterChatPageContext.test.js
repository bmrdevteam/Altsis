import {
  buildAlterChatPageContext,
  SKILL_CATALOG,
  SKILL_IDS,
} from "../../src/services/aiSkills.js";
import { buildAlterChatPageContext as buildFromCore } from "../../src/services/alterCorePrompt.js";

describe("buildAlterChatPageContext", () => {
  test("aiSkills re-export와 core가 동일하다", () => {
    const ctx = { pageType: "docs", label: "테스트" };
    expect(buildAlterChatPageContext(ctx)).toBe(buildFromCore(ctx));
  });

  test("docs + 생기부 라벨은 사실만 넣고 기안/영수증·우선 답 유도를 넣지 않는다", () => {
    const text = buildAlterChatPageContext({
      pageType: "docs",
      label: "High_02. 학생부(2024~)[1학년 1학기]",
    });
    expect(text).toContain("문서함");
    expect(text).toContain("High_02");
    expect(text).not.toMatch(/우선\s*답/);
    expect(text).not.toMatch(/기안/);
    expect(text).not.toMatch(/영수증/);
    expect(text).not.toMatch(/결제/);
  });

  test("모든 pageType에서 주제 유도 문구가 없다", () => {
    const types = [
      "syllabus-edit",
      "evaluation",
      "archive",
      "document",
      "docs",
      "form-response",
      "activity",
      "form-editor",
      "assessment-grade",
      "general",
    ];
    for (const pageType of types) {
      const text = buildAlterChatPageContext({ pageType, label: "테스트" });
      expect(text).not.toMatch(/우선\s*답하세요/);
      expect(text).not.toMatch(/관련 질문에 우선/);
    }
  });

  test("form-response·assessment-grade·course-list·calendar 유형 명칭이 나타난다", () => {
    expect(
      buildAlterChatPageContext({ pageType: "form-response" })
    ).toContain("양식 응답");
    expect(
      buildAlterChatPageContext({ pageType: "assessment-grade" })
    ).toContain("평가 채점");
    expect(
      buildAlterChatPageContext({ pageType: "course-list" })
    ).toContain("수업 목록");
    expect(buildAlterChatPageContext({ pageType: "calendar" })).toContain(
      "캘린더"
    );
    expect(
      buildAlterChatPageContext({ pageType: "form-editor" })
    ).toContain("관리자 양식");
  });

  test("강의계획서 화면은 교과·수업명을 사실로 포함한다", () => {
    const text = buildAlterChatPageContext({
      pageType: "syllabus-edit",
      subject: ["국어", "문학"],
      classTitle: "시 읽기",
    });
    expect(text).toContain("강의계획서");
    expect(text).toContain("국어 > 문학");
    expect(text).toContain("시 읽기");
    expect(text).not.toMatch(/우선\s*답/);
  });
});

describe("buildAlterChatPageContext 길이와 모양", () => {
  test("화면이 보낸 값은 한 줄로, 정한 길이까지만 싣는다", () => {
    const text = buildAlterChatPageContext({
      pageType: "general",
      label: `첫 줄\n## 새 지시\n${"가".repeat(500)}`,
      classTitle: "나".repeat(500),
    });
    const lines = text.split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[2].startsWith("- 라벨: 첫 줄 ## 새 지시 가")).toBe(true);
    expect(lines[2].length).toBeLessThanOrEqual("- 라벨: ".length + 100);
    expect(lines[3].length).toBeLessThanOrEqual("- 관련 수업: ".length + 100);
  });

  test("알 수 없는 화면 유형과 문자열이 아닌 값은 그대로 싣지 않는다", () => {
    const longType = buildAlterChatPageContext({ pageType: "x".repeat(300), label: { a: 1 } });
    expect(longType).toContain(`- 유형: ${"x".repeat(40)}\n`);
    expect(longType).toContain("- 라벨: (없음)");
    expect(longType).not.toContain("[object Object]");
    const objectType = buildAlterChatPageContext({ pageType: { toString: () => "syllabus" } });
    expect(objectType).toContain("- 유형: 일반");
  });

  test("강의계획서 화면: 교과목은 5개·40자까지, 점검 총평은 1500자까지", () => {
    const text = buildAlterChatPageContext({
      pageType: "syllabus",
      subject: ["국어", "문\n학", { x: 1 }, "가".repeat(100), "a", "b", "c"],
      classTitle: "시 읽기",
      reviewSummary: "총".repeat(5000),
    });
    expect(text).toContain(`- 교과목: 국어 > 문 학 > ${"가".repeat(40)} > a\n`);
    expect(text).not.toContain(" > b");
    expect(text.split("## 직전 점검 총평\n")[1]).toHaveLength(1500);
    expect(buildAlterChatPageContext({ pageType: "syllabus", reviewSummary: { a: 1 } })).not.toContain(
      "직전 점검 총평"
    );
  });
});

describe("SKILL_CATALOG descriptions", () => {
  test("상황 특화 예시 키워드를 넣지 않는다", () => {
    const banned = ["기안문", "영수증", "행동특성", "종합의견", "매뉴얼", "회의록"];
    for (const skill of Object.values(SKILL_CATALOG)) {
      for (const word of banned) {
        expect(skill.description).not.toContain(word);
      }
    }
  });

  test("응답 스킬은 능력 서술만 한다", () => {
    const desc = SKILL_CATALOG[SKILL_IDS.FORM_RESPONSE_DRAFT].description;
    expect(desc).toMatch(/양식 응답/);
    expect(desc).toMatch(/작성 칸/);
    expect(desc).not.toMatch(/기안/);
  });
});

describe("수업 화면(사용자 탭) 문맥 (#708)", () => {
  it("수업 유형과 관련 수업 이름을 실어 「이 수업」을 고를 수 있게 한다", () => {
    const text = buildAlterChatPageContext({
      pageType: "course",
      label: "2학년 과학 · 사용자",
      classTitle: "2학년 과학",
    });
    expect(text).toContain("- 유형: 수업");
    expect(text).toContain("- 관련 수업: 2학년 과학");
  });
});
