import { saidEndTime } from "../endWords.js";

test("한글로 말한 길이도 말한 것으로 본다(#2830: 「한 시간으로」라고 했는데 끝 시각을 말하지 않았다고 답함)", () => {
  for (const said of ["오후 3시에 한 시간으로 넣어 줘", "두 시간짜리 회의", "반 시간만", "3시에 2시간", "3시부터 5시"]) expect(saidEndTime(said)).toBe(true);
  for (const said of ["오후 3시에 회의 넣어 줘", "한 시간 전에 알려 줘", "3시 회의, 30분 전 알림"]) expect(saidEndTime(said)).toBe(false);
});
