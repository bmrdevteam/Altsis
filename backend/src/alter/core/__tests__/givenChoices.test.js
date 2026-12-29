import { emptyAnswerText, EMPTY_ANSWER_FALLBACK } from "../emptyAnswer.js";
import { changedChoices, givenChoices, keepChoicesNote, movedChoicesNote } from "../givenChoices.js";
import { addMissingWeekdays } from "../koDates.js";

const ASK = "1. 기울기는? ①1 ②2 ③3 ④6 (정답 ②)\n2. y축과 만나는 점은? ①(2,0) ②(0,-6) ③(-6,0) ④(0,6) (정답 ②)\n3. 값은? (정답 1)";

test("줄마다 적어 준 보기를 읽는다", () => {
  expect(givenChoices(ASK)).toEqual([["1", "2", "3", "6"], ["(2,0)", "(0,-6)", "(-6,0)", "(0,6)"]]);
  expect(givenChoices("2번은 정답 ②로 해 줘")).toEqual([]);
});

test("바뀐 보기만 짚는다", () => {
  const second = { options: ["(2, 0)", "(0, -6)", "(-6, 0)", "(0, 6)"] };
  expect(changedChoices(ASK, [{ options: ["1", "2", "3", "4"] }, second])).toEqual([["1", "2", "3", "6"]]);
  expect(changedChoices(ASK, [{ options: ["1", "2", "3", "6"] }, second])).toEqual([]);
  expect(changedChoices(ASK, [{ label: "주관식" }])).toEqual([]);
});

test("글이 비어도 만든 것이 있으면 알린다", () => {
  expect(emptyAnswerText({ draft: { title: "학부모 안내문" } })).toContain("「학부모 안내문」 초안을 만들었습니다");
  expect(emptyAnswerText({ confirmation: {} })).toContain("확인 카드");
  expect(emptyAnswerText({})).toBe(EMPTY_ANSWER_FALLBACK);
});

test("음력 날짜에는 요일을 붙이지 않는다", () => {
  const now = new Date("2026-12-26T00:00:00Z");
  expect(addMissingWeekdays("1884년 12월 4일(음력 10월 17일)", now).text).toBe("1884년 12월 4일(음력 10월 17일)");
  expect(addMissingWeekdays("12월 30일까지", now).text).toBe("12월 30일(수)까지");
});

const SCIENCE = "2번: 전류에 대한 설명으로 옳지 않은 것은? ① 전류의 세기는 전압에 비례한다 ② 단위는 A이다 ③ 저항이 크면 전류의 세기나 전압이 준다 ④ 전류는 -극에서 +극으로 흐른다 (정답 ④)";

test("문서가 준 보기의 번호를 옮겼으면 준 차례대로 되돌리게 한다(#2847 78묶음)", () => {
  const moved = "**2.** 옳지 않은 것은?\n\n① 단위는 A이다\n② 전류의 세기는 전압에 비례한다\n③ 전류는 -극에서 +극으로 흐른다\n④ 저항이 크면 전류의 세기도 전압이 준다";
  expect(movedChoicesNote(SCIENCE, moved)).toContain("① 전류의 세기는 전압에 비례한다 ② 단위는 A이다");
  const kept = "① 전류의 세기는 전압에 비례한다.\n② 단위는 A이다.\n③ 저항이 크면 전류의 세기나 전압이 준다.\n④ 전류는 -극에서 +극으로 흐른다.";
  expect(movedChoicesNote(SCIENCE, kept)).toBe("");
  expect(movedChoicesNote(SCIENCE, "① 전혀 ② 다른 ③ 문항의 ④ 보기")).toBe("");
  expect(movedChoicesNote(`${SCIENCE}\n보기는 섞어 줘`, moved)).toBe("");
});

test("준 보기가 있으면 정답을 고루 두라는 말을 싣지 않는다", () => {
  expect(keepChoicesNote(SCIENCE)).toContain("그대로 둡니다");
  expect(keepChoicesNote("객관식 5문항 만들어 줘")).toBe("");
});
