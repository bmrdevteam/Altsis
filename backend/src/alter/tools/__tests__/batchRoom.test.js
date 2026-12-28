import { batchFull } from "../lib/batchRoom.js";

const many = (toolName, n) => Array.from({ length: n }, () => ({ toolName }));

test("알림은 여덟까지, 서로 다른 일은 셋까지 한 카드에 담는다", () => {
  expect(batchFull(many("create_reminder", 7), "create_reminder")).toBeNull();
  expect(batchFull(many("create_reminder", 8), "create_reminder").error).toBe("ONE_CARD_PER_TURN");
  expect(batchFull(many("create_board_post", 2), "create_reminder")).toBeNull();
  expect(batchFull(many("create_board_post", 3), "create_reminder").summary).toContain("담기지 않았습니다");
});
