import { appendSpoken, clock, toPieces, TWord, wordsToText } from "./voiceWords";

const word = (text: string, start: number, end: number, join = false): TWord => ({ text, start, end, ...(join ? { join } : {}) });

it("붙여 쓰는 낱말은 띄우지 않는다", () => {
  expect(wordsToText([word("안녕", 0, 1), word("하세요.", 1, 2, true), word("오늘", 2, 3)])).toBe("안녕하세요. 오늘");
});

it("앞 묶음의 끝 낱말에 붙는 말이면 그렇게 알린다", () => {
  expect(toPieces([word("하세요.", 1, 2, true)], { end: 1, text: "안녕" })).toEqual([{ text: "하세요.", join: true, paragraph: false }]);
});

it("문장을 끝내고 오래 쉬면 새 문단이다", () => {
  const words = [word("정합니다.", 0, 1), word("다음은", 4, 5), word("버스예요.", 5, 6), word("네.", 6.5, 7)];
  expect(toPieces(words, null)).toEqual([
    { text: "정합니다.", join: false, paragraph: false },
    { text: "다음은 버스예요. 네.", join: false, paragraph: true },
  ]);
  // 문장 가운데에서 생각하느라 쉰 것은 나누지 않는다
  expect(toPieces([word("그러니까", 4, 5)], { end: 1, text: "버스는" })).toEqual([{ text: "그러니까", join: false, paragraph: false }]);
});

it("쓰던 글과 말 사이는 한 칸이다", () => {
  expect(appendSpoken("", "네")).toBe("네");
  expect(appendSpoken("쓰던 글", "네")).toBe("쓰던 글 네");
  expect(appendSpoken("쓰던 글\n", "네")).toBe("쓰던 글\n네");
  expect(appendSpoken("쓰던 글", "")).toBe("쓰던 글");
});

it("시간을 읽기 쉽게 쓴다", () => {
  expect([0, 62.7, 3700].map(clock)).toEqual(["0:00", "1:02", "1:01:40"]);
});
