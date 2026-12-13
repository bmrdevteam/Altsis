import { nextResumeStep, resumeLabel } from "./useConfirmationResume";
import type { TAlterPlanStatus } from "./confirmationApi";

const plan = (over: Partial<TAlterPlanStatus> = {}): TAlterPlanStatus => ({
  id: "p1",
  cardId: "c".repeat(32),
  state: "open",
  steps: [
    { n: 1, purpose: "공개로 바꾸기", status: "done" },
    { n: 2, purpose: "글 보여 주기", status: "pending" },
  ],
  lines: [],
  ...over,
});

describe("남은 단계 이어 하기(#866)", () => {
  it("열린 계획의 첫 대기 단계를 잇는다", () => {
    expect(nextResumeStep(plan())?.n).toBe(2);
  });
  it("닫힌·취소된 계획이나 대기 단계가 없으면 잇지 않는다", () => {
    expect(nextResumeStep(plan({ state: "cancelled" }))).toBeNull();
    expect(nextResumeStep(plan({ steps: [{ n: 1, purpose: "x", status: "done" }] }))).toBeNull();
    expect(nextResumeStep(plan({ cardId: "" }))).toBeNull();
    expect(nextResumeStep(null)).toBeNull();
  });
  it("말풍선 글에 몇 번째 단계인지 적는다", () => {
    expect(resumeLabel("글 보여 주기", 2, 2)).toBe("남은 단계 이어 하기 2/2: 글 보여 주기");
  });
});
