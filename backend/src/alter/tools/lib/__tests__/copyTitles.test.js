import { isCopyTitle, originalAmongCopies, stripCopyMarks } from "../copyTitles.js";
import { pickReadableForm } from "../readableForm.js";

describe("원본과 복사본(2026-12-12 재측정 quiz-grading-setup)", () => {
  test("제목 끝의 (복사)를 알아본다", () => {
    expect(isCopyTitle("광합성 퀴즈 (복사)")).toBe(true);
    expect(isCopyTitle("광합성 퀴즈")).toBe(false);
    expect(stripCopyMarks("광합성 퀴즈 (복사) (복사)")).toBe("광합성 퀴즈");
  });

  test("원본 하나와 그 복사본뿐이면 원본을 고르고, 다른 이름이 섞이면 고르지 않는다", () => {
    const title = (row) => row.title;
    const a = { title: "광합성 단원 확인 퀴즈" };
    const b = { title: "광합성 단원 확인 퀴즈 (복사)" };
    const c = { title: "광합성 실험 퀴즈" };
    expect(originalAmongCopies([b, a], title)).toEqual({ original: a, copies: [b] });
    expect(originalAmongCopies([a, b, c], title)).toBe(null);
    expect(originalAmongCopies([b, { title: "광합성 단원 확인 퀴즈 (복사) (복사)" }], title)).toBe(null);
  });

  test("응답을 볼 활동을 고를 때 되묻지 않고 원본을 읽는다", async () => {
    const board = { _id: "b".repeat(24), name: "2학년 과학" };
    const original = { form: { _id: "a".repeat(24), title: "광합성 단원 확인 퀴즈" }, board };
    const copy = { form: { _id: "c".repeat(24), title: "광합성 단원 확인 퀴즈 (복사)" }, board };
    const ctx = {
      deps: {
        readableFormPairs: async () => ({ visible: [copy, original], hiddenClass: [] }),
        countSubmittedRows: async () => 0,
      },
    };
    const picked = await pickReadableForm(ctx, "광합성 퀴즈");
    expect(picked.pair).toBe(original);
    expect(picked.note).toContain("이름이 맞는 원본을 읽었습니다");
    expect(picked.error).toBeUndefined();
  });

  test("응답이 있는 것이 하나면 그것을 고르는 규칙이 먼저다", async () => {
    const board = { _id: "b".repeat(24), name: "2학년 과학" };
    const original = { form: { _id: "a".repeat(24), title: "광합성 퀴즈" }, board };
    const copy = { form: { _id: "c".repeat(24), title: "광합성 퀴즈 (복사)" }, board };
    const ctx = {
      deps: {
        readableFormPairs: async () => ({ visible: [original, copy], hiddenClass: [] }),
        countSubmittedRows: async (form) => (form === copy.form ? 5 : 0),
      },
    };
    expect((await pickReadableForm(ctx, "광합성")).pair).toBe(copy);
    const both = { ...ctx, deps: { ...ctx.deps, countSubmittedRows: async () => 2 } };
    expect((await pickReadableForm(both, "광합성")).error).toContain("사용자에게 어느 것인지 물으세요");
  });
});
