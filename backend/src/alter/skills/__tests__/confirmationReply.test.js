import { confirmationReply } from "../confirmationReply.js";

describe("confirmationReply (#866)", () => {
  it("passes the step plan so the screen can start the next step", () => {
    const plan = { id: "p1", cardId: "c1", state: "open", steps: [{ n: 2, purpose: "옮기기", status: "pending" }], lines: [] };
    const body = confirmationReply({ ok: true, applied: true, text: "저장했습니다.", skillId: "create_calendar_event", plan });
    expect(body.plan).toEqual(plan);
    expect(body.message).toBe("저장했습니다.");
    expect(body.applied).toBe(true);
  });

  it("leaves plan out when the card has none", () => {
    const body = confirmationReply({ ok: true, text: "저장했습니다." });
    expect("plan" in body).toBe(false);
    expect(body).toMatchObject({ ok: true, applied: false, cancelled: false, skill: null, draft: null, images: [], confirmation: null });
  });
});
