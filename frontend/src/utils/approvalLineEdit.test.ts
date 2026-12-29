import {
  addDraftStep,
  canMoveDraftStep,
  isDraftChanged,
  laterStepsDraft,
  lineEditPayload,
  lineEditSummary,
  moveDraftStep,
  readLineEdits,
  removeDraftStep,
} from "./approvalLineEdit";
import type { TApprovalValueV2 } from "./approvalLine";

const person = (userId: string) => ({ user: `oid-${userId}`, userId, userName: `${userId} 선생님` });

const value: TApprovalValueV2 = {
  version: 2,
  currentStep: 1,
  overallStatus: "pending",
  steps: [
    { order: 0, label: "1차 승인", mode: "pick", approver: person("jo"), status: "approved" },
    { order: 1, label: "2차 승인", mode: "pick", approver: person("kim"), status: "pending" },
    { order: 2, label: "3차 승인", mode: "pick", approver: person("lee"), status: "waiting" },
    { order: 3, label: "교장 결재", mode: "fixed", approver: person("principal"), status: "waiting" },
  ],
};

describe("approval line edit draft", () => {
  test("starts from the steps after the current one", () => {
    const draft = laterStepsDraft(value);
    expect(draft.map((s) => [s.fromIndex, s.approver?.userId, s.fixed])).toEqual([
      [2, "lee", false],
      [3, "principal", true],
    ]);
    expect(isDraftChanged(value, draft)).toBe(false);
    expect(lineEditPayload(draft)).toEqual([{ fromIndex: 2 }, { fromIndex: 3 }]);
  });

  test("adds a new approver before the trailing fixed step", () => {
    const draft = addDraftStep(laterStepsDraft(value), person("park"), "new-1");
    expect(draft.map((s) => s.approver?.userId)).toEqual(["lee", "park", "principal"]);
    expect(isDraftChanged(value, draft)).toBe(true);
    expect(lineEditPayload(draft)).toEqual([
      { fromIndex: 2 },
      { approver: person("park") },
      { fromIndex: 3 },
    ]);
  });

  test("fixed steps stay: no removal, no swap with another fixed step", () => {
    const draft = laterStepsDraft(value);
    expect(removeDraftStep(draft, 1)).toBe(draft);
    expect(removeDraftStep(draft, 0).map((s) => s.fromIndex)).toEqual([3]);
    const twoFixed = [{ ...draft[0], fixed: true }, draft[1]];
    expect(canMoveDraftStep(twoFixed, 0, 1)).toBe(false);
    expect(moveDraftStep(twoFixed, 0, 1)).toBe(twoFixed);
    expect(canMoveDraftStep(draft, 0, -1)).toBe(false);
    expect(moveDraftStep(draft, 0, 1).map((s) => s.fromIndex)).toEqual([3, 2]);
  });

  test("reads and summarizes the edit history", () => {
    const entries = readLineEdits({
      lineEdits: [
        {
          userId: "kim",
          userName: "김선생",
          stepIndex: 1,
          added: [{ userId: "park", userName: "박선생" }],
          removed: [{ userId: "lee", userName: "" }],
        },
        { userId: "bad" },
        { userId: "kim", userName: "", stepIndex: 1, added: [], removed: [] },
      ],
    });
    expect(entries).toHaveLength(2);
    expect(lineEditSummary(entries[0])).toBe(
      "김선생님이 결재라인을 바꿨습니다. 추가: 박선생 · 제외: lee"
    );
    expect(lineEditSummary(entries[1])).toBe("kim님이 결재라인을 바꿨습니다. 순서 변경");
    expect(readLineEdits(null)).toEqual([]);
  });
});
