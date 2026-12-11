import { rankGuideHit } from "../lib/guideRank.js";

const content = [
  "## 강의계획서 생성",
  "강의계획서를 작성하면 수업이 개설됩니다.",
  "### 1단계: 기본 정보 입력",
  "좌측 **수업 개설**로 들어갑니다.",
  "다음 기본 정보를 입력합니다.",
  "| 항목 | 설명 |",
  "|---|---|",
  "| 수업명 | 이름 |",
  "### 2단계: 시간표 설정",
  "요일과 교시를 고릅니다.",
  "### 4단계: Alter로 초안·점검",
  "상단 **Alter** 아이콘을 열면 초안 Skill이 추천됩니다.",
].join("\n");

test("뒤 단계가 맞으면 들어가는 길(절 첫머리와 1단계)도 발췌에 넣는다", () => {
  const { excerpt } = rankGuideHit({ key: "courses.md", title: "수업", content }, "Alter 초안", 0);
  expect(excerpt).toContain("[4단계: Alter로 초안·점검]");
  expect(excerpt).toContain("수업 개설");
  expect(excerpt).not.toContain("| 수업명");
  expect(excerpt.indexOf("1단계")).toBeLessThan(excerpt.indexOf("4단계"));
});

test("낱말 무게를 주면 그 꼴로 세어, 무거운 낱말이 맞는 조각이 앞선다", () => {
  const a = { key: "a.md", title: "a", content: "## 가\n시간표를 봅니다." };
  const b = { key: "b.md", title: "b", content: "## 나\n초안 초안 초안." };
  const weights = new Map([
    ["시간표", 5],
    ["초안", 1],
  ]);
  const ra = rankGuideHit(a, "시간표 초안", 1, weights);
  const rb = rankGuideHit(b, "시간표 초안", 0, weights);
  expect(ra.score).toBeGreaterThan(rb.score);
});
