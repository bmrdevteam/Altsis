import { answerKeys, asksSpreadKeys, keyClash, keyClashNote } from "../answerKeySpread.js";

/** 정답 위치를 서로 다르게 하라고 했는데 2·3번 정답이 같은 ③이었다(#893). */
const ASK = "객관식 3문항 만들어줘. 정답 위치는 서로 다르게 해줘.";
const SAME = ["1번 정답: ②", "2번 정답: ③", "3번 정답: ③"].join("\n");

describe("정답 위치 겹침(#893)", () => {
  test("정답 위치를 다르게 하라는 요청을 알아본다", () => {
    expect(asksSpreadKeys(ASK)).toBe(true);
    expect(asksSpreadKeys("정답 번호가 겹치지 않게 해줘")).toBe(true);
    expect(asksSpreadKeys("정답은 중복 없이")).toBe(false);
    expect(asksSpreadKeys("객관식 3문항 만들어줘")).toBe(false);
  });

  test("정답 줄의 보기 번호를 문항 차례로 읽는다", () => {
    expect(answerKeys(SAME)).toEqual(["②", "③", "③"]);
    expect(answerKeys("1. ④\n2) ①\n정답: ②")).toEqual(["④", "①", "②"]);
    expect(answerKeys("① 사과\n② 배\n③ 감")).toEqual([]);
    expect(answerKeys("**정답**: 1번 ②, 2번 ③, 3번 ③")).toEqual(["②", "③", "③"]);
    expect(answerKeys("- **1번**: ② (난이도 하)\n| 2 | ③ | 해설 |")).toEqual(["②", "③"]);
  });

  test("겹친 위치를 찾고 다시 쓰라는 안내를 만든다", () => {
    const clash = keyClash(ASK, SAME);
    expect(clash).toEqual({ keys: ["②", "③", "③"], repeated: ["③"] });
    const note = keyClashNote(clash);
    expect(note).toContain("1번 ②, 2번 ③, 3번 ③");
    expect(note).toContain("③ 위치가 겹칩니다");
  });

  test("요청이 없거나 정답이 모두 다르면 보지 않는다", () => {
    expect(keyClash("객관식 3문항 만들어줘", SAME)).toBeNull();
    expect(keyClash(ASK, "1번 정답: ②\n2번 정답: ③\n3번 정답: ①")).toBeNull();
    expect(keyClash(ASK, "1번 정답: ②")).toBeNull();
  });
});
