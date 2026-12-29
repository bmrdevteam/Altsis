import { closeReplaced, confirmationCardState } from "./confirmationCard";
import { cardOutcomeLine } from "./historyWindow";

const card = (id: string, extra = {}) => ({ id, stage: "before_execute", status: "pending", ...extra });

describe("고친 카드가 앞 카드를 대신할 때(#2863)", () => {
  it("앞 카드를 닫고 새 카드는 그대로 둔다", () => {
    const [old, next] = closeReplaced([{ confirmation: card("a") }, { confirmation: card("b", { replaces: "a" }) }]);
    expect(confirmationCardState(old.confirmation)).toBe("cancelled");
    expect(cardOutcomeLine(old.confirmation)).toContain("새 카드로 바뀜");
    expect(confirmationCardState(next.confirmation)).toBe("pending");
  });

  it("대신하는 카드가 아니면 바꾸지 않는다", () => {
    const messages = [{ confirmation: card("a") }, { confirmation: card("b") }];
    expect(closeReplaced(messages)).toBe(messages);
  });
});
