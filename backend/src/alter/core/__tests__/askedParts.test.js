const { askedParts, missingAsked } = require("../askedParts.js");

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
