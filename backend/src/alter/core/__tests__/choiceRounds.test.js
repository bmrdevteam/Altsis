import { choiceRoundsNote } from "../choiceRounds.js";

test("지망 배정을 부탁한 턴에만 지망별로 돌라는 안내를 싣는다(#2940)", () => {
  expect(choiceRoundsNote("밀린 학생은 2지망(정원 초과 시 3지망)으로 배정해 28명 전원 배정표를 만들어 줘")).toContain("모두의 1지망을 먼저");
  expect(choiceRoundsNote("1지망 기준 동아리별 신청 인원을 표로 정리해 줘")).toBe("");
  expect(choiceRoundsNote("자습 감독을 배정해 줘")).toBe("");
});
