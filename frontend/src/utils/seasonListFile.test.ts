import { classroomNamesFromRows, subjectsFromRows } from "./seasonListFile";

test("숫자 호수는 글자로, 빈 줄은 뺀다", () => {
  expect(classroomNamesFromRows([{ 강의실: 101 }, { 강의실: " 음악실 " }, { 비고: "x" }])).toEqual(["101", "음악실"]);
});

test("교과목의 숫자 칸도 글자로, 빈 줄은 뺀다", () => {
  expect(subjectsFromRows([{ 교과: "수학", 학점: 3 }, { 교과: "", 학점: "" }])).toEqual({
    label: ["교과", "학점"],
    data: [["수학", "3"]],
  });
});
