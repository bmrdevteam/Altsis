import { EventEmitter } from "events";
import { installProcessGuards } from "../../src/utils/processGuards.js";

describe("installProcessGuards", () => {
  test("잡히지 않은 거부를 기록하고, 두 번 불러도 처리기는 하나", () => {
    const proc = new EventEmitter();
    const logger = { error: jest.fn() };
    installProcessGuards(logger, proc);
    installProcessGuards(logger, proc);
    expect(proc.listenerCount("unhandledRejection")).toBe(1);

    proc.emit("unhandledRejection", new Error("lost promise"));
    proc.emit("unhandledRejection", "plain reason");
    expect(logger.error).toHaveBeenCalledTimes(2);
    expect(logger.error.mock.calls[0][0]).toContain("lost promise");
    expect(logger.error.mock.calls[1][0]).toContain("plain reason");
  });
});
