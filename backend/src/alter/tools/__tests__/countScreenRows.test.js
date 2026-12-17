import tool, { filterScreenRows } from "../defs/countScreenRows.tool.js";
import { screenOf } from "../../core/screenContext.js";
import { mustSayChecks } from "../../core/counts.js";
import { missingFacts } from "../../core/answerFacts.js";

// 기준선 ct-screen-filter-count와 같은 가짜 화면(과학 탐구 보고서 제출 현황).
const page = {
  pageType: "sheet",
  chatSnapshot: {
    totalCount: 8,
    items: [
      { title: "강하늘", fields: { 학년: "1", 제출: "제출", 점수: "9" } },
      { title: "고바다", fields: { 학년: "1", 제출: "미제출", 점수: "" } },
      { title: "남구름", fields: { 학년: "1", 제출: "제출", 점수: "7" } },
      { title: "도별", fields: { 학년: "2", 제출: "제출", 점수: "8" } },
      { title: "류나무", fields: { 학년: "2", 제출: "미제출", 점수: "" } },
      { title: "문바람", fields: { 학년: "1", 제출: "제출", 점수: "10" } },
      { title: "변들", fields: { 학년: "2", 제출: "제출", 점수: "6" } },
      { title: "서강", fields: { 학년: "1", 제출: "미제출", 점수: "" } },
    ],
  },
};

describe("count_screen_rows", () => {
  test("겹치는 조건은 코드가 센다(1학년 중 8점 이상 = 2명)", async () => {
    const out = await tool.handler({ pageContext: page }, { where: [{ field: "학년", equals: "1학년" }, { field: "점수", atLeast: 8 }], unit: "명" });
    expect(out.count).toBe(2);
    expect(out.summary).toContain("강하늘");
    expect(out.summary).toContain("문바람");
    expect(out.summary).not.toContain("도별");
    expect(out.mustSay[0].n).toBe(2);
    expect(out.mustSay[0].unit).toBe("명");
  });

  test("세는 말을 안 받으면 답의 「2명」도 「2개」도 맞게 숫자만 본다(r11 #1661 뒤 4.19 Alt)", async () => {
    const out = await tool.handler({ pageContext: page }, { where: [{ field: "학년", equals: "1" }, { field: "점수", atLeast: 8 }] });
    const [check] = mustSayChecks(out.mustSay);
    expect(check.tokens).toEqual([{ number: "2", unit: "" }]);
    expect(missingFacts("그중 8점 이상은 2명(강하늘, 문바람)입니다.", [check])).toEqual([]);
  });

  test("빈 칸 조건과 칸 이름 띄어쓰기를 무시한다", () => {
    const view = screenOf(page);
    const out = filterScreenRows(view, [{ field: " 학 년", equals: "1" }, { field: "점수", blank: true }]);
    expect(out.hits.map((hit) => hit.title)).toEqual(["고바다", "서강"]);
  });

  test("없는 칸이면 있는 칸 이름을 돌려준다", async () => {
    const out = await tool.handler({ pageContext: page }, { where: [{ field: "반", equals: "1" }] });
    expect(out.summary).toContain("화면 목록에 없는 칸: 반");
    expect(out.summary).toContain("학년, 제출, 점수");
    expect(out.mustSay).toBeUndefined();
  });

  test("화면이 목록을 보낸 채팅 턴에만 싣는다", () => {
    expect(tool.include({ mode: "chat", screenRows: true })).toBe(true);
    expect(tool.include({ mode: "chat" })).toBe(false);
    expect(tool.include({ mode: "schedule", screenRows: true })).toBe(false);
  });
});
