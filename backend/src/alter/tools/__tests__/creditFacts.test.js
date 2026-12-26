import { creditFacts } from "../defs/lookupCreditRules.tool.js";
import { factsLeftOut } from "../../core/answerFacts.js";
import { mustSayLines } from "../../core/counts.js";

test("학점 규정 줄을 답이 꼭 전할 사실로 낸다(2026-12-11 5~8차: 선택 17학점이 빠짐)", () => {
  const hits = [
    { title: "시간표", creditLines: ["월 1교시 국어 2학점"] },
    {
      title: "교육계획서",
      creditLines: ["필수학점: 매 쿼터 6학점을 모두 이수한다.", "선택학점: 쿼터당 최소 17학점 이상 이수한다.", "수학 2학점"],
    },
  ];
  // 학점 숫자만 있고 규정 말이 없는 줄(시간표)은 건너뛰고, 규정 줄이 있는 문서를 본다.
  expect(creditFacts([hits[0]])).toEqual([]);
  const facts = mustSayLines(creditFacts(hits));
  expect(facts).toEqual(["필수학점: 매 쿼터 6학점을 모두 이수한다.", "선택학점: 쿼터당 최소 17학점 이상 이수한다."]);
  const answer = "졸업 총 학점은 문서에 없습니다. 필수학점은 매 쿼터 6학점입니다.";
  expect(factsLeftOut(answer, facts)).toEqual(["선택학점: 쿼터당 최소 17학점 이상 이수한다."]);
});

test("학점 규정이 하나도 없으면 다시 찾아도 같다고 알린다", () => {
  const { empty } = require("../defs/lookupCreditRules.tool.js");
  expect(empty("졸업", true).summary).toContain("다시 불러도 같습니다");
  expect(empty("졸업", true).display).toBe(empty("졸업").summary);
});
