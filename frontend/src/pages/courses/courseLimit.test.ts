import { countLimitText, limitText } from "./courseLimit";

test("정원 0은 제한 없음이고, 정원을 모르는 예전 수강도 undefined로 적지 않는다", () => {
  expect([limitText(20), limitText(0), limitText(undefined)]).toEqual(["20", "제한 없음", "제한 없음"]);
  expect([countLimitText(16, 20), countLimitText(16, 0), countLimitText(undefined, undefined)]).toEqual(["16/20", "16/-", "0/-"]);
});
