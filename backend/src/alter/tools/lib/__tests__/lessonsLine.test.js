import { lessonsLine } from "../dayAgenda.js";

const lesson = (day, start, end) => ({ kind: "class", title: "2학년 과학", start: `${day} ${start}`, end: `${day} ${end}` });
const exam = { kind: "school", title: "2학기 기말고사", start: "2027-01-06", end: "2027-01-08", allDay: true };

test("시험 기간에 놓인 수업을 따로 센다", () => {
  const line = lessonsLine([lesson("2027-01-04", "10:50", "11:35"), lesson("2027-01-06", "09:55", "10:40"), lesson("2027-01-08", "11:45", "12:30"), exam]);
  expect(line).toContain("수업 3건 가운데 학교 일정과 겹치지 않는 수업 1건, 겹치는 수업 2건");
  expect(line).toContain("1월 6일(수) 09:55 2학년 과학(2학기 기말고사)");
});

test("시각이 있는 학교 일정은 시각이 겹칠 때만 센다", () => {
  const meeting = (start, end) => ({ kind: "school", title: "교직원 회의", start: `2027-01-04 ${start}`, end: `2027-01-04 ${end}` });
  expect(lessonsLine([lesson("2027-01-04", "10:50", "11:35"), meeting("15:30", "16:30")])).toBe("");
  expect(lessonsLine([lesson("2027-01-04", "10:50", "11:35"), meeting("11:00", "12:00")])).toContain("겹치는 수업 1건");
});
