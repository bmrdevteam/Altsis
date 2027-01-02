import { courseIdByTime, courseLabelByTime, timetableCourses } from "./courseTimetable";

test("강의실이 없는 수업은 빈 괄호 없이 수업명만 적는다", () => {
  const courses = [
    { _id: "a", classTitle: "문학", classroom: "101", time: [{ label: "월1" }, { label: "수2" }] },
    { _id: "b", classTitle: "자치", classroom: "", time: [{ label: "금3" }] },
    { _id: "c", classTitle: "진로" },
  ];
  expect(courseLabelByTime(courses)).toEqual({ 월1: "문학(101)", 수2: "문학(101)", 금3: "자치" });
  expect(courseIdByTime(courses)).toEqual({ 월1: "a", 수2: "a", 금3: "b" });
  expect(courseLabelByTime(undefined)).toEqual({});
});

test("교사의 시간표에는 가르치는 수업도 나오고, 누르면 담당 수업으로 간다", () => {
  const all = timetableCourses([{ _id: "e1", classTitle: "연수", time: [{ label: "월1" }] }], [{ _id: "s1", classTitle: "과학", time: [{ label: "화2" }] }]);
  expect(courseIdByTime(all)).toEqual({ 월1: "enrolled/e1", 화2: "mentoring/s1" });
});
