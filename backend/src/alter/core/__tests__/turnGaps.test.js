import { turnGapsNote } from "../turnGaps.js";

test("차례로 이어지는 시간표에서 사이 시간은 차례 사이에만 둔다(#2947)", () => {
  expect(turnGapsNote("09:00 시작, 반당 45분+환기 10분 기준으로 1~4반 시간표를 짜서 기존 문서에 넣어 줘.")).toContain("마지막 차례 뒤에는 없음");
  expect(turnGapsNote("내일 시간표 알려 줘")).toBe("");
  expect(turnGapsNote("45분 수업안 짜 줘. 시간표 말고")).toBe("");
});
