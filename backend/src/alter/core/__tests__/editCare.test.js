import { feedbackNote, rubricNote } from "../answerCare.js";
import { askedLines, filledNote, linesNote, receiverNote, settledNote, stepsNote } from "../editCare.js";

test("정한 줄·문장 수를 읽는다", () => {
  expect(askedLines("논의 내용은 세 줄로 줄여 줘")).toEqual({ size: 3, unit: "줄", each: false });
  expect(askedLines("사유를 딱 3문장으로 줄여 줘")).toEqual({ size: 3, unit: "문장", each: false });
  expect(askedLines("돌려줄 말 두 문장씩 써 줘")).toEqual({ size: 2, unit: "문장", each: true });
  for (const text of ["안내문 써 줘", "해설은 줄로 나눠 줘", "표로 바꿔 줘"]) expect(askedLines(text)).toBeNull();
  expect(linesNote("세 줄로 줄여 줘")).toContain("정확히 3줄");
  expect(linesNote("표로 바꿔 줘")).toBe("");
});

test("확인 열이 있던 표와 받는 곳이 둘인 메모에만 붙는다", () => {
  expect(settledNote(["이름", "합계", "확인"])).toContain("옛 값");
  expect(settledNote(["이름", "합계"])).toBe("");
  expect(receiverNote("받는 곳 푸른내보건소, 끝에 '센터장 귀하'")).toContain("두 이름");
  expect(receiverNote("푸른내보건소장 귀하로 써 줘")).toBe("");
});

test("단계로 바꾸라는 말, 비워 둔 값을 채우는 말, 기준표를 고치는 말에 붙는다", () => {
  expect(stepsNote("신청 방법만 1, 2, 3 단계로 바꿔 줘")).toContain("행동 하나");
  expect(stepsNote("수준을 세 단계로 줄여 줘")).toBe("");
  expect(filledNote("올해 참가는 92명이래", "참가: (추후 안내)")).toContain("전제");
  expect(filledNote("올해 참가는 92명이래", "참가: 88명")).toBe("");
  expect(filledNote("표로 바꿔 줘", "참가: (추후 안내)")).toBe("");
  expect(rubricNote("제작 기준만 더 구체적으로 써 줘", "## 채점 기준표")).toContain("점수가 하나만");
  expect(rubricNote("참가 기준을 써 줘", "## 안내")).toBe("");
});

test("학생 글을 붙여 주고 피드백을 부탁할 때만 빠짐없이 짚으라는 안내가 붙는다", () => {
  const essay = "우리 반 친구들에게 물었더니 많은 친구가 그렇다고 답했다. ".repeat(6);
  expect(feedbackNote(`학생에게 줄 피드백 써 줘.\n${essay}`)).toContain("하나도 빼지 않고");
  expect(feedbackNote("피드백 쓰는 법 알려 줘")).toBe("");
  expect(feedbackNote(essay)).toBe("");
});
