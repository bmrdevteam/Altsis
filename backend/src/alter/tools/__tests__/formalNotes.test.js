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
