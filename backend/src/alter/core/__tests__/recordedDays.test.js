import { givenYearsNote, restateGivenYears } from "../givenYears.js";
import { noteActions } from "../noteActions.js";
import { recordedDays } from "../recordedDays.js";

const now = new Date("2026-12-28T01:00:00Z");
const record = "우리 반이 강낭콩을 기른 기록이야.\n3월 9일 씨를 심음 · 3월 20일 싹이 나옴 · 5월 2일 꽃이 핌";

test("날마다 있었던 일을 적은 기록의 날짜는 지난 해다", () => {
  expect([...recordedDays(record)]).toEqual(["3-9", "3-20", "5-2"]);
  expect(restateGivenYears("2027년 3월 9일에 심고 2027년 5월 2일에 꽃이 피었어요.", record, now).text).toBe("2026년 3월 9일에 심고 2026년 5월 2일에 꽃이 피었어요.");
  expect(givenYearsNote(record, now)).toContain("2026년 3월 9일(월)");
});

test("앞으로 할 일이나 날짜 하나뿐인 말은 기록으로 보지 않는다", () => {
  for (const said of ["3월 9일 입학식 · 3월 20일 학부모 총회", "3월 9일 씨를 심을 예정임 · 3월 20일 옮겨 심을 예정임", "3월 9일 씨를 심음", "가온: 4월 2일로 하죠. 다들 좋다고 함\n나린: 4월 9일까지 받죠. 그렇게 하기로 함", "2027년 3월 9일 씨를 심음 · 2027년 3월 20일 싹이 나옴"]) expect(recordedDays(said).size).toBe(0);
});

test("점수는 동작으로 풀지 않는다", () => expect(noteActions("저 수행 84점\n중간 72점")).toEqual([]));

test("쓴 돈을 날짜마다 적은 장부의 날짜도 지난 해다(ch-24d)", () => {
  const ledger = "동아리 3월 회비 장부야.\n지출: 3월 5일 지도 인쇄 18,000원, 3월 12일 구급약 23,400원, 3월 19일 호루라기 9,600원";
  expect([...recordedDays(ledger)]).toEqual(["3-5", "3-12", "3-19"]);
  expect(restateGivenYears("- 2027년 3월 5일 지도 인쇄", "이걸로 학부모 안내도 써 줘", now, undefined, { heard: ledger }).text).toBe("- 2026년 3월 5일 지도 인쇄");
  for (const said of [ledger.replace("장부야", "지출 계획이야"), ledger.replace("장부야", "예산이야"), ledger.replace("지출", "수입")]) expect(recordedDays(said).size).toBe(0);
});
