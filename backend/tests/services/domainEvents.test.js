import { emitDomainEvent, onDomainEvent } from "../../src/events/domainEvents.js";

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("domain event bus", () => {
  it("구독자가 던져도 이벤트를 낸 쪽은 계속 진행하고 다른 구독자도 받는다", () => {
    const received = [];
    const offBroken = onDomainEvent("form_submitted", () => {
      throw new Error("구독자 실패");
    });
    const offHealthy = onDomainEvent("form_submitted", (payload) => {
      received.push(payload.entityId);
    });
    try {
      expect(() =>
        emitDomainEvent("form_submitted", { academyId: "demo", entityId: "row1" })
      ).not.toThrow();
      expect(received).toEqual(["row1"]);
    } finally {
      offBroken();
      offHealthy();
    }
  });

  it("비동기 구독자의 거절이 처리되지 않은 채 남지 않는다", async () => {
    const unhandled = [];
    const onUnhandled = (err) => unhandled.push(err);
    process.on("unhandledRejection", onUnhandled);
    const off = onDomainEvent("dm_received", async () => {
      throw new Error("큐 저장 실패");
    });
    try {
      emitDomainEvent("dm_received", { academyId: "demo" });
      await flush();
      await flush();
      expect(unhandled).toEqual([]);
    } finally {
      off();
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("해제한 구독자는 더 이상 받지 않고, 모르는 이름은 무시한다", () => {
    let calls = 0;
    const off = onDomainEvent("calendar_created", () => {
      calls += 1;
    });
    emitDomainEvent("calendar_created", { academyId: "demo" });
    off();
    emitDomainEvent("calendar_created", { academyId: "demo" });
    emitDomainEvent("not_a_real_event", { academyId: "demo" });
    expect(calls).toBe(1);
    expect(onDomainEvent("not_a_real_event", () => {})()).toBeUndefined();
  });
});
