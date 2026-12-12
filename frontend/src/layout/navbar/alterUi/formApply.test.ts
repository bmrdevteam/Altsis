import { formApplyPlan, formCreateBody } from "./formApply";

const blocks = [{ id: "b1", type: "paragraph" }];

describe("form apply", () => {
  test("a draft without confirmation is not a save body", () => {
    const plan = formApplyPlan(
      { title: "10학년 시간표", formType: "timetable", blocks },
      false
    );
    expect(plan.ok).toBe(false);
    expect(plan).not.toHaveProperty("body");
  });

  test("confirmation plus blocks creates a form, and an open editor does not", () => {
    const draft = {
      confirmationId: "card-1",
      title: "10학년 시간표",
      formType: "timetable",
      blocks,
    };
    const saved = formApplyPlan(draft, false);
    expect(saved).toEqual({
      ok: true,
      target: "create",
      body: formCreateBody(draft),
      keptOpen: false,
    });
    expect(saved.ok && saved.body).toEqual({
      type: "timetable",
      title: "10학년 시간표",
      data: blocks,
    });
    expect(formApplyPlan(draft, true)).toEqual({ ok: true, target: "editor" });
  });

  test("저장된 양식이 열려 있으면 새로 쓴 초안은 덮어쓰지 않고 새 양식으로 만든다 (#726)", () => {
    const draft = { confirmationId: "card-2", title: "결과 통지표", formType: "print", blocks, writeMode: "create" };
    const plan = formApplyPlan(draft, { formId: "form-1", blockCount: 12 });
    expect(plan).toEqual({ ok: true, target: "create", body: formCreateBody(draft), keptOpen: true });
    // 새 양식 편집기(저장 전, 빈 양식)와 부분 수정은 편집기에 넣는다.
    expect(formApplyPlan(draft, { formId: "", blockCount: 0 })).toEqual({ ok: true, target: "editor" });
    expect(formApplyPlan({ ...draft, writeMode: "refine" }, { formId: "form-1", blockCount: 12 })).toEqual({
      ok: true,
      target: "editor",
    });
  });
});
