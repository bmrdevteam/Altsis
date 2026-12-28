import { asksTableOnly, withoutAlarmTalk } from "../tableAsk.js";

test("표를 만들어 달라는 말만 표로 본다", () => {
  expect(asksTableOnly("교사용 준비 일정표도 만들어 줘. 행사마다 두 주 전 날짜를 '준비 시작'으로 넣어서.")).toBe(true);
  expect(asksTableOnly("체크리스트 짜줘")).toBe(true);
});

test("저장이나 알림을 말했으면 막지 않는다", () => {
  for (const message of [
    "내일 오후 4시에 회의 일정 넣어 줘",
    "준비 일정표 만들고 날짜마다 알림도 걸어 줘",
    "이 일정표를 캘린더에 정리해 넣어 줘",
    "모레 오전 9시에 시간표 확인하라고 알려 줘",
    "진행",
    "",
  ]) expect(asksTableOnly(message)).toBe(false);
});

test("표만 부탁한 턴의 답에서 알림을 못 만든다는 말만 뺀다", () => {
  const ask = "교사용 준비 일정표도 만들어 줘";
  const answer = "일정표를 만들었습니다.\n\n리마인더는 제가 만들 수 없어 등록하지 못했습니다. 세부 항목은 비워 두었습니다.";
  expect(withoutAlarmTalk(answer, ask)).toBe("일정표를 만들었습니다.\n\n세부 항목은 비워 두었습니다.");
  expect(withoutAlarmTalk(answer, "내일 회의 알림 걸어 줘")).toBe(answer);
});
