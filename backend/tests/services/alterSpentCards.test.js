/**
 * 대화 기록의 대기 카드가 실제로는 이미 쓰였으면 「쓰임」으로 보인다(#1159 35R: 새로고침하면 카드가 되살아남).
 */
const mockFind = jest.fn();

jest.mock("../../src/models/AlterConfirmation.js", () => ({
  AlterConfirmation: () => ({ find: (...args) => mockFind(...args) }),
}));
jest.mock("../../src/models/User.js", () => ({ User: () => ({}) }));

import { withSpentCards } from "../../src/services/alterConfirmations.js";

const lean = (docs) => ({ select: () => ({ lean: async () => docs }) });

describe("withSpentCards", () => {
  beforeEach(() => mockFind.mockReset());

  test("쓰인 카드는 consumed, 취소한 카드는 cancelled로 덮는다", async () => {
    mockFind.mockReturnValue(lean([{ confirmationId: "a", status: "pending" }, { confirmationId: "b", status: "cancelled" }]));
    const rows = [
      { _id: 1, confirmation: { id: "a", status: "pending" } },
      { _id: 2, confirmation: { id: "b" } },
      { _id: 3, confirmation: { id: "c", status: "pending" } },
      { _id: 4 },
    ];
    const out = await withSpentCards("x", rows);
    expect(out.map((row) => row.confirmation?.status)).toEqual(["consumed", "cancelled", "pending", undefined]);
  });

  test("쓰였지만 결과가 없는 카드는 하는 중, 오래되면 모름으로 가른다", async () => {
    const now = Date.parse("2026-12-31T00:10:00Z");
    mockFind.mockReturnValue(lean([
      { confirmationId: "a", status: "consumed", updatedAt: new Date("2026-12-31T00:09:00Z") },
      { confirmationId: "b", status: "consumed", updatedAt: new Date("2026-12-31T00:00:00Z") },
      { confirmationId: "c", status: "cancelled", updatedAt: new Date("2026-12-31T00:09:00Z") },
    ]));
    const rows = ["a", "b", "c", "d"].map((id) => ({ confirmation: { id, status: "pending" } }));
    const out = await withSpentCards("x", rows, now);
    expect(out.map((row) => row.confirmation.unfinished)).toEqual(["running", "unknown", undefined, undefined]);
  });

  test("대기 카드가 없으면 DB에 묻지 않는다", async () => {
    const rows = [{ confirmation: { id: "a", status: "consumed" } }, {}];
    expect(await withSpentCards("x", rows)).toBe(rows);
    expect(mockFind).not.toHaveBeenCalled();
  });
});
