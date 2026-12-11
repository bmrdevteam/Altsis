import { gradingContextForAgent } from "./gradingContext";

const draft = { byField: {}, final: {} };

describe("에이전트용 채점 시트", () => {
  test("시트의 응답 id·이름·상태를 보내고, 확정된 행의 초안은 뺀다", () => {
    const ctx = gradingContextForAgent(
      { formId: "f1", formTitle: "프로젝트 쿼터 보고서" } as any,
      [
        { rowId: "r1", respondentName: "엄다은", finalized: false, empty: true, currentDraft: draft },
        { rowId: "r2", respondentName: "김민준", finalized: true, empty: false, currentDraft: draft },
      ] as any
    );
    expect(ctx?.formId).toBe("f1");
    expect(ctx?.rows).toEqual([
      { rowId: "r1", name: "엄다은", finalized: false, empty: true },
      { rowId: "r2", name: "김민준", finalized: true, empty: false },
    ]);
    expect(Object.keys(ctx?.currentDrafts || {})).toEqual(["r1"]);
  });

  test("채점 화면이 아니면 보내지 않는다", () => {
    expect(gradingContextForAgent(undefined, [])).toBeNull();
    expect(gradingContextForAgent({ formId: "" } as any, [])).toBeNull();
  });
});
