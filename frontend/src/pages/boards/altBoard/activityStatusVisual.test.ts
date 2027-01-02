import { TAltForm } from "types/altForm";
import { getActivityBadgeLabel, isResponseQuotaUsed, spentResponseCount } from "./activityStatusVisual";

const form = (extra: Partial<TAltForm> = {}): TAltForm =>
  ({
    _id: "f1",
    title: "활동",
    settings: { requiredMode: true, allowMultipleResponses: false },
    fields: [],
    isActive: true,
    ...extra,
  }) as TAltForm;

describe("getActivityBadgeLabel", () => {
  test("required unsubmitted stays 미제출 even with drafts", () => {
    expect(
      getActivityBadgeLabel(
        form({
          mySubmitted: false,
          myResponseCount: 0,
          myDraftCount: 1,
        })
      )
    ).toBe("미제출");
  });

  test("required+multiple shows n/N from submitted count only", () => {
    expect(
      getActivityBadgeLabel(
        form({
          settings: {
            requiredMode: true,
            allowMultipleResponses: true,
            requiredResponseCount: 3,
          } as TAltForm["settings"],
          mySubmitted: false,
          myResponseCount: 1,
          myDraftCount: 1,
        })
      )
    ).toBe("필수 1/3");
  });

  test("반려돼 새로 낼 수 있으면 「반려」, 마감되면 「마감」", () => {
    const rejected = { mySubmitted: true, myRejected: true, myResponseCount: 1 };
    expect(getActivityBadgeLabel(form(rejected))).toBe("반려");
    expect(getActivityBadgeLabel(form({ ...rejected, settings: { closeAt: "2020-01-01T00:00:00Z" } as TAltForm["settings"] }))).toBe("마감");
  });

  test("submitted badge when mySubmitted", () => {
    expect(
      getActivityBadgeLabel(
        form({
          mySubmitted: true,
          myResponseCount: 1,
          myDraftCount: 0,
        })
      )
    ).toBe("제출완료");
  });

  test("non-respondent does not show 미제출", () => {
    expect(
      getActivityBadgeLabel(
        form({
          mySubmitted: false,
          myResponseCount: 0,
          myRespondent: false,
        })
      )
    ).toBe("");
  });
});

it("한 번만 내는 활동에서 반려된 응답은 낸 횟수로 치지 않는다", () => {
  const approval: any = { _id: "ok", type: "approval", approvalLine: { steps: [{ order: 0, label: "담임", mode: "pick" }] } };
  const row = (status: string): any => ({
    _id: status,
    data: { ok: { version: 2, overallStatus: status, currentStep: 0, steps: [{ order: 0, label: "담임", status, approver: { userId: "t" } }] } },
  });
  const once = form({ fields: [approval] });
  expect(spentResponseCount(once, [row("rejected")])).toBe(0);
  expect(isResponseQuotaUsed(once, spentResponseCount(once, [row("pending"), row("rejected")]))).toBe(true);
  const many = form({ fields: [approval], settings: { allowMultipleResponses: true } as any });
  expect(spentResponseCount(many, [row("rejected"), row("approved")])).toBe(2);
});
