import { scheduleCardText, scheduleConfirmBody, scheduleProposalState } from "./scheduleProposal";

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

  test("a delete card names the schedule and says delete, not save", () => {
    expect(scheduleCardText({ action: "delete", scheduleId: "s1", title: " 아침 할 일 " })).toEqual({
      heading: "예약 삭제",
      line: "「아침 할 일」 예약을 삭제합니다.",
      confirm: "삭제",
      done: "삭제했습니다.",
    });
    // 제목 없이 저장된 예전 카드
    expect(scheduleCardText({ action: "delete", scheduleId: "s1" }).line).toBe("이 예약을 삭제합니다.");
  });

  test("a create card keeps its title and the save wording", () => {
    expect(scheduleCardText({ action: "create", title: "월요일 할 일" })).toEqual({
      heading: "월요일 할 일",
      line: "",
      confirm: "저장",
      done: "저장했습니다.",
    });
    expect(scheduleCardText({ action: "create" }).heading).toBe("예약");
  });
});
