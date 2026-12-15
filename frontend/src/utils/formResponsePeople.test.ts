import { TAltFormField } from "types/altForm";
import {
  applyPeopleDraft,
  describeFormResponsePeople,
  formatPeopleDraft,
  TPeopleContext,
} from "./formResponsePeople";

const MUSE = { user: "oid-m", userId: "adminMuse", userName: "관리자뮤즈" };
const HEAD = { user: "oid-h", userId: "head01", userName: "시험실장" };

const approvalField = (circulationMode: "off" | "pick" = "pick") =>
  ({
    _id: "f-appr",
    type: "approval",
    label: "결재",
    approvalLine: {
      steps: [
        { order: 0, label: "부장", mode: "pick" },
        { order: 1, label: "교육지원실장", mode: "fixed", approver: HEAD },
        { order: 2, label: "교감", mode: "pick" },
      ],
      circulation: { mode: circulationMode, users: [] },
    },
  } as unknown as TAltFormField);

const ctx = (nestedCirculation = true): TPeopleContext => ({
  approvalCandidates: [MUSE],
  circulationCandidates: [MUSE],
  nestedCirculation,
});

describe("결재·회람 칸과 Alter(#868 #829)", () => {
  test("결재선을 지정 단계·고정 결재자·후보로 알린다", () => {
    expect(describeFormResponsePeople(approvalField(), undefined, ctx())).toEqual({
      steps: [
        { no: 1, label: "부장" },
        { no: 2, label: "교감" },
      ],
      fixed: [{ label: "교육지원실장", name: "시험실장" }],
      circulation: { mode: "pick", current: [] },
      approvalCandidates: [MUSE],
      circulationCandidates: [MUSE],
    });
  });

  test("고른 사람을 결재선 순서에 넣고 고정 단계는 지킨다", () => {
    const next = applyPeopleDraft(
      approvalField(),
      undefined,
      { kind: "people", steps: [{ no: 2, approver: MUSE }], circulation: [MUSE] },
      ctx()
    ) as any;
    expect(next.steps.map((s: any) => [s.label, s.mode, s.approver?.userId])).toEqual([
      ["부장", "pick", undefined],
      ["교육지원실장", "fixed", "head01"],
      ["교감", "pick", "adminMuse"],
    ]);
    expect(next.circulation).toEqual([MUSE]);
    expect(next.overallStatus).toBe("pending");
  });

  test("빈 칸만 채우기면 이미 고른 단계는 두고, 바뀔 것이 없으면 null", () => {
    const first = applyPeopleDraft(
      approvalField("off"),
      undefined,
      { kind: "people", steps: [{ no: 1, approver: MUSE }] },
      ctx()
    );
    const other = { ...MUSE, userId: "other", userName: "다른교사" };
    expect(
      applyPeopleDraft(approvalField("off"), first, { kind: "people", steps: [{ no: 1, approver: other }] }, ctx(), true)
    ).toBeNull();
    expect(
      applyPeopleDraft(approvalField("off"), first, { kind: "people", steps: [{ no: 1, approver: MUSE }] }, ctx())
    ).toBeNull();
  });

  test("회람 칸이 따로 있으면 결재 칸 안 회람은 쓰지 않고, 회람 칸에 넣는다", () => {
    const next = applyPeopleDraft(
      approvalField(),
      undefined,
      { kind: "people", steps: [{ no: 1, approver: MUSE }], circulation: [MUSE] },
      ctx(false)
    ) as any;
    expect(next.circulation).toEqual([]);
    const circ = { _id: "f-circ", type: "circulation", label: "회람" } as unknown as TAltFormField;
    expect(applyPeopleDraft(circ, [], { kind: "people", circulation: [MUSE] }, ctx(false))).toEqual([MUSE]);
  });

  test("미리보기 줄", () => {
    expect(
      formatPeopleDraft({ kind: "people", steps: [{ no: 1, label: "부장", approver: MUSE }], circulation: [MUSE] })
    ).toBe("부장 · 관리자뮤즈\n회람 · 관리자뮤즈");
  });
});
