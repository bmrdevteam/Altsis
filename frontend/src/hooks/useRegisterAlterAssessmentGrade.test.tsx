import { renderHook, act } from "@testing-library/react";
import useRegisterAlterAssessmentGrade from "./useRegisterAlterAssessmentGrade";

const mockRegister = jest.fn();
jest.mock("contexts/alterContext", () => ({
  useAlter: () => ({ registerPageContext: mockRegister }),
}));

const form: any = {
  _id: "form1",
  title: "평가",
  fields: [{ _id: "f1", label: "설명", type: "textarea", gradingMethod: "manual_score", points: 10 }],
};
const row = (assessment?: any): any => ({
  _id: "r1",
  _respondentName: "학생",
  data: { f1: "답", ...(assessment ? { _assessment: assessment } : {}) },
});
const graded = { byField: { f1: { score: 5 } }, final: { status: "draft" } };

const setup = (first: any, persistGrade = jest.fn()) =>
  renderHook(
    ({ rows }: { rows: any[] }) =>
      useRegisterAlterAssessmentGrade({
        enabled: true,
        form,
        rows,
        currentRow: null,
        gradeDraft: { byField: {}, final: {} } as any,
        setGradeDraft: jest.fn(),
        setRows: jest.fn(),
        persistGrade,
      }),
    { initialProps: { rows: [first] } }
  );
const latest = () => mockRegister.mock.calls[mockRegister.mock.calls.length - 1][0];
const apply = async () => {
  let result: any;
  await act(async () => {
    result = await latest().applyGradeDraft({ rows: [{ rowId: "r1", byField: { f1: { score: 5 } } }] });
  });
  return result;
};

beforeEach(() => {
  mockRegister.mockReset();
  mockRegister.mockReturnValue(() => undefined);
});

describe("Alter 채점 화면 등록", () => {
  it("사람이 채점을 저장하면 다시 등록해 「미채점만」 목록이 바로 줄어든다", () => {
    const view = setup(row());
    expect(mockRegister).toHaveBeenCalledTimes(1);
    view.rerender({ rows: [row(graded)] });
    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(latest().getAssessmentGradeRows()[0].empty).toBe(false);
  });

  it("넣지 못한 까닭을 가려 알린다", async () => {
    setup(row(graded));
    expect(await apply()).toMatchObject({ applied: false, reason: "same" });
    setup(row({ ...graded, final: { status: "finalized" } }));
    expect(await apply()).toMatchObject({ applied: false, reason: "finalized" });
    setup(row(), jest.fn().mockRejectedValue(new Error("끊김")));
    expect(await apply()).toMatchObject({ applied: false, reason: "failed" });
  });
});
