import { describeAlterRoutine } from "./alterScheduleLabel";

describe("describeAlterRoutine", () => {
  test("labels an event routine separately from a clock routine", () => {
    expect(
      describeAlterRoutine({
        trigger: "event",
        event: { types: ["form_submitted", "dm_received"], debounceMs: 15 * 60 * 1000 },
      })
    ).toBe("이벤트 · 제출, 1:1 메시지 · 15분 모아서");
    expect(
      describeAlterRoutine({
        trigger: "time",
        timezone: "Asia/Seoul",
        schedule: { kind: "daily", time: "08:00" },
      })
    ).toBe("매일 08:00 (Asia/Seoul)");
  });

  test("shows the narrowing conditions that apply to the chosen events", () => {
    expect(
      describeAlterRoutine({
        trigger: "event",
        event: {
          types: ["form_submitted", "dm_received"],
          filters: { boardIds: ["b1"], formIds: ["f1", "f2"], senderUserIds: ["u1"] },
        },
      })
    ).toBe("이벤트 · 제출, 1:1 메시지 · 15분 모아서 · 조건: 보드 1개, 양식 2개, 보낸 사람 1명");
    // 1:1 메시지만 고른 예약에는 보드·양식 조건이 적용되지 않으므로 적지 않는다.
    expect(
      describeAlterRoutine({
        trigger: "event",
        event: { types: ["dm_received"], filters: { boardIds: ["b1"], senderUserIds: [] } },
      })
    ).toBe("이벤트 · 1:1 메시지 · 15분 모아서");
  });
});
