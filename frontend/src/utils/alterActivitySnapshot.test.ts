import { activitySnapshotFields, builderDateText } from "./alterActivitySnapshot";

describe("activitySnapshotFields (#1442)", () => {
  const cur = {
    description: "시험 신청",
    fields: [
      { label: "날짜", type: "date", required: true },
      { label: "이름", type: "text", required: true },
      { label: "희망 시간대", type: "select", required: true },
      { label: "메모", type: "textarea", required: false },
    ],
    settings: {
      openAt: "",
      closeAt: "2026-12-27T23:59",
      allowResubmit: false,
      allowMultipleResponses: true,
    },
  };

  it("화면에 보이는 마감일·필수 질문을 싣는다", () => {
    const out = activitySnapshotFields(cur, 30);
    expect(out.마감일).toBe("2026-12-27 23:59");
    expect(out.시작일).toBe("(정하지 않음)");
    expect(out.필드수).toBe("4");
    expect(out.필수질문).toBe("3개: 날짜, 이름, 희망 시간대");
    expect(out.필드목록).toContain("1. 날짜 (date) — 필수");
    expect(out.필드목록).toContain("4. 메모 (textarea)");
    expect(out.필드목록).not.toContain("4. 메모 (textarea) — 필수");
    expect(out.여러번응답).toBe("켬");
    expect(out.재제출).toBe("끔");
  });

  it("요일 일정·목표 횟수는 켠 때만 적는다", () => {
    const out = activitySnapshotFields(
      {
        fields: [],
        settings: {
          requiredMode: true,
          requiredResponseCount: 3,
          weekdaySchedule: { enabled: true, daysOfWeek: [1, 3], startTime: "09:00", endTime: "18:00", endDayOffset: 0 },
        },
      },
      30
    );
    expect(out.요일일정).toBe("월·수 09:00~18:00");
    expect(out.목표제출횟수).toBe("3");
    expect(out.필수질문).toBe("없음");
    expect(activitySnapshotFields({ fields: [] }, 30).요일일정).toBeUndefined();
  });

  it("빈 날짜는 정하지 않음", () => {
    expect(builderDateText("")).toBe("(정하지 않음)");
  });
});
