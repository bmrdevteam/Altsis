import { courseWhen, myCoursesResult, orderCourses, teachesCourse } from "../defs/getMyCourses.tool.js";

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

describe("가르치는 수업과 개설만 한 수업(2026-12-11 하루 평가 2차 8번: 남의 수업을 내 시간표로 읽음)", () => {
  const me = "u-me";
  test("teachers에 내가 있어야 가르치는 수업, teachers가 비면 개설자", () => {
    expect(teachesCourse({ user: me, teachers: [{ _id: "u-lee" }] }, me)).toBe(false);
    expect(teachesCourse({ user: "u-admin", teachers: [{ _id: me }] }, me)).toBe(true);
    expect(teachesCourse({ user: me, teachers: [] }, me)).toBe(true);
    expect(teachesCourse({ user: me }, "")).toBe(false);
  });

  test("개설만 한 수업은 openedOnly로 나누고 선생님 이름을 붙인다", () => {
    const result = myCoursesResult([
      { classTitle: "1학년 국어", teaches: false, teachers: ["선생님01"], when: "목 3교시 10:50–11:35" },
      { classTitle: "창의융합 프로젝트", teaches: true, when: "화 5·6교시(2교시 연속)", room: "2-1 교실", enrolled: 16 },
    ]);
    expect(result.courses.map((c) => c.classTitle)).toEqual(["창의융합 프로젝트"]);
    expect(result.courses[0].teaches).toBeUndefined();
    expect(result.openedOnly).toEqual([{ classTitle: "1학년 국어", teachers: ["선생님01"], when: "목 3교시 10:50–11:35" }]);
    expect(result.count).toBe(1);
    expect(result.summary).toContain("courses만");
    expect(result.display).toBe("담당 수업 1개 · 개설만 1개");
  });

  test("개설만 한 수업이 없으면 예전 모양 그대로", () => {
    const result = myCoursesResult([{ classTitle: "과학", teaches: true }]);
    expect(result.openedOnly).toBeUndefined();
    expect(result.display).toBe("수업 1개");
    expect(myCoursesResult([]).courses).toEqual([]);
  });
});
