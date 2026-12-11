import { courseWhen, orderCourses } from "../defs/getMyCourses.tool.js";

describe("내 수업 차례와 시간 한 줄(2026-12-11 측정: 요일 순 아님, 영어 답은 이름만)", () => {
  const courses = [
    { classTitle: "진로역량", time: [{ label: "7교시", day: "화", start: "14:50", end: "15:35" }, { label: "8교시", day: "화", start: "15:40", end: "16:25" }] },
    { classTitle: "시간 없음" },
    { classTitle: "우주정거장", time: [{ label: "5교시", day: "월", start: "13:00", end: "13:45" }] },
    { classTitle: "기숙사임원", time: [{ label: "3교시", day: "월", start: "10:50", end: "11:35" }] },
  ];

  test("요일·시작 시각 차례, 시간 없는 수업은 맨 뒤", () => {
    expect(orderCourses(courses).map((c) => c.classTitle)).toEqual(["기숙사임원", "우주정거장", "진로역량", "시간 없음"]);
  });

  test("시간 한 줄", () => {
    expect(courseWhen(courses[0].time)).toBe("화 7·8교시(2교시 연속) 14:50–16:25");
    expect(courseWhen([{ day: "목", label: "3교시", start: "10:40", end: "11:25" }])).toBe("목 3교시 10:40–11:25");
    expect(courseWhen([{ day: "월", label: "1교시" }, { day: "월", label: "3교시" }])).toBe("월 1·3교시");
    expect(courseWhen([])).toBeUndefined();
  });
});
