import { scheduleConfirmBody, scheduleProposalState } from "./scheduleProposal";

describe("schedule proposal card", () => {
  test("restores saved and dismissed cards from history", () => {
    expect(scheduleProposalState({ id: "a", action: "create", status: "saved" })).toMatchObject({
      scheduleSaved: true,
      scheduleDismissed: false,
    });
    expect(scheduleProposalState({ id: "a", action: "delete", status: "dismissed" }).scheduleDismissed).toBe(true);
    expect(scheduleProposalState({ id: "a", action: "create", status: "pending" })).toMatchObject({
      scheduleSaved: false,
      scheduleDismissed: false,
    });
    expect(scheduleProposalState(null).scheduleProposal).toBeNull();
    expect(scheduleProposalState({ action: "run" }).scheduleProposal).toBeNull();
  });

  test("confirms by id when the server gave one", () => {
    const withId = { id: "a".repeat(32), action: "create" as const, title: "x" };
    expect(scheduleConfirmBody("s1", withId)).toEqual({ season: "s1", proposalId: withId.id });
    const legacy = { action: "create" as const, title: "x" };
    expect(scheduleConfirmBody("s1", legacy)).toEqual({ season: "s1", proposal: legacy });
  });
});
