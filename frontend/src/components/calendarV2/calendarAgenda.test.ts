import { agendaTimeLabel, buildAgenda, todayLabel } from "./calendarAgenda";

// Tuesday 8 December 2026, 14:00 local time
const NOW = new Date(2026, 11, 8, 14, 0);

const ev = (
  title: string,
  start: Date,
  end: Date,
  extra: Record<string, unknown> = {}
) => ({ _id: title, title, start, end, ...extra });

describe("buildAgenda", () => {
  it("counts today's events, the rest of the week and the next ones", () => {
    const agenda = buildAgenda(
      [
        ev("past", new Date(2026, 11, 7, 9), new Date(2026, 11, 7, 10)),
        ev("today-earlier", new Date(2026, 11, 8, 9), new Date(2026, 11, 8, 10)),
        ev("today-later", new Date(2026, 11, 8, 16), new Date(2026, 11, 8, 17)),
        ev("thu", new Date(2026, 11, 10, 13), new Date(2026, 11, 10, 15)),
        ev("next-week", new Date(2026, 11, 14, 9), new Date(2026, 11, 14, 10)),
        ev("all-week", new Date(2026, 11, 7), new Date(2026, 11, 12), {
          isAllDay: true,
        }),
      ],
      NOW
    );

    expect(agenda.todayCount).toBe(3);
    expect(agenda.remainingThisWeek).toBe(2);
    expect(agenda.upcoming.map((i) => i.title)).toEqual([
      "today-later",
      "thu",
      "next-week",
    ]);
  });

  it("ignores events without valid dates", () => {
    expect(buildAgenda([{ title: "x", start: "nope" }], NOW).upcoming).toEqual(
      []
    );
  });
});

describe("labels", () => {
  it("formats today and time ranges in Korean", () => {
    expect(todayLabel(NOW)).toBe("12월 8일 화요일");
    const [item] = buildAgenda(
      [ev("a", new Date(2026, 11, 9, 13), new Date(2026, 11, 9, 15))],
      NOW
    ).upcoming;
    expect(agendaTimeLabel(item)).toBe("오후 1:00 – 3:00");
    const [cross] = buildAgenda(
      [ev("b", new Date(2026, 11, 9, 11), new Date(2026, 11, 9, 13))],
      NOW
    ).upcoming;
    expect(agendaTimeLabel(cross)).toBe("오전 11:00 – 오후 1:00");
  });
});
