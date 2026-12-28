import { formalAnswerNote, sameCardNote } from "../lib/formalSheet.js";

const built = { trimmed: [], line: [], dropped: ["교장 박교장"], circulation: [], unpicked: [], draft: false };

test("같은 값으로 다시 부른 카드에만 다시 부르지 말라고 한다", () => {
  const ctx = { turnFacts: {} };
  expect(sameCardNote(ctx, { a: 1 })).toBe("");
  expect(sameCardNote(ctx, { a: 1 })).toContain("다시 부르지 말고");
  expect(sameCardNote(ctx, { a: 2 })).toBe("");
});

test("묶음에서 빠진 고정 결재자는 결재하지 않는다고 알린다", () => {
  expect(formalAnswerNote(built)).toContain("결재하지 않는 분: 교장 박교장");
});

test("이미 물었거나 비워 두라고 한 결재자는 다시 묻지 않게 한다(#2847 38·39묶음)", () => {
  const built = { trimmed: [], line: [], dropped: [], circulation: [], unpicked: ["부장"], draft: true };
  expect(formalAnswerNote(built, [{ userName: "가나다" }])).toContain("한 번만 물으세요(후보: 가나다)");
  const again = formalAnswerNote(built, [{ userName: "가나다" }], true);
  expect(again).toContain("다시 묻지 말고");
  expect(again).not.toContain("가나다");
});
