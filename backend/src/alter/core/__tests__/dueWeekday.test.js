import { relativeDatesNote } from "../koDates.js";

const now = new Date("2026-12-31T01:00:00Z"); // 목요일
test("앞의 「이번 주」를 이어받은 기한이 지난 날이면 다음에 오는 그 요일로 센다", () => {
  const note = relativeDatesNote("신청서는 이번 주 금요일까지 돌리기. 난로는 수리 맡기기 월요일까지.", now);
  expect(note).toContain('"이번 주 금요일" = 1월 1일(금)');
  expect(note).toContain('"월요일까지" = 1월 4일(월)');
  expect(note).not.toContain("12월 28일");
});
test("지난 날을 스스로 말했으면 그대로 둔다", () => {
  expect(relativeDatesNote("이번 주 월요일까지 낸 것만 세어 줘", now)).toContain("12월 28일(월)");
});
