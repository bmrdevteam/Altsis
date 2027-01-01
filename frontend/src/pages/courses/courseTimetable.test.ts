import { courseIdByTime, courseLabelByTime } from "./courseTimetable";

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
