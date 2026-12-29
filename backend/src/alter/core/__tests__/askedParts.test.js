const { askedParts, missingAsked, missingGiven } = require("../askedParts.js");

const ask = "체육대회 운영 계획서 만들어 줘. 교사 8명, 운동장 1개. 종목 4개, 시간표, 역할 분담, 안전 계획, 눈 올 때 대안까지.";
const doc = "# 계획서\n### 종목 (4개)\n### 시간표\n### 역할 분담\n| 안전 담당 | 2명 |\n## 유의 사항\n- 안전하게 한다\n## 눈 올 때 대안";

test("늘어놓아 부탁한 항목 가운데 없는 것만 찾는다", () => {
  expect(missingAsked(ask, doc)).toEqual(["안전 계획"]);
  expect(missingAsked(ask, `${doc}\n## 안전 관리\n- 점검`)).toEqual([]);
});
test("시각·기간의 까지나 짧은 목록은 항목이 아니다", () => {
  expect(askedParts("국어, 수학, 1월 5일까지 내 줘")).toEqual([]);
  expect(askedParts("표지, 목차까지 만들어 줘")).toEqual([]);
  expect(askedParts("시간표 만들어 줘")).toEqual([]);
});
test("붙여 넣은 글의 이름표가 문서에서 빠지면 알린다(2026-12-29 ch-13a)", () => {
  const plan = "올해 것으로 바꿔 줘.\n기간: 7월 26일~30일\n대상: 48명\n합계: 990,000원\n기대 효과: 자신감을 기른다.";
  expect(missingGiven(plan, "## 기간\n## 대상\n| 합계 | 1 |\n## 목적\n자신감을 기른다.")).toEqual(["기대 효과"]);
  expect(missingGiven(plan, "기간 대상 합계\n## 기대하는 점")).toEqual([]);
  expect(missingGiven("시간: 10시\n장소: 강당\n안내문 써 줘", "안내문")).toEqual([]);
});
