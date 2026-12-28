import { asksTableOnly, tableOnlyRefusal } from "../tableAsk.js";

test("표를 만들어 달라는 말만 표로 본다", () => {
  expect(asksTableOnly("교사용 준비 일정표도 만들어 줘. 행사마다 두 주 전 날짜를 '준비 시작'으로 넣어서.")).toBe(true);
  expect(tableOnlyRefusal("체크리스트 짜줘").error).toBe("TABLE_ASKED");
});

test("저장이나 알림을 말했으면 막지 않는다", () => {
  for (const message of [
    "내일 오후 4시에 회의 일정 넣어 줘",
    "준비 일정표 만들고 날짜마다 알림도 걸어 줘",
    "이 일정표를 캘린더에 정리해 넣어 줘",
    "모레 오전 9시에 시간표 확인하라고 알려 줘",
    "진행",
    "",
  ]) expect(tableOnlyRefusal(message)).toBeNull();
});
