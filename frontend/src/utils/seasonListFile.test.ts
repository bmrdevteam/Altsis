import { classroomNamesFromRows, subjectsFromRows } from "./seasonListFile";

test("숫자 호수는 글자로, 빈 줄은 뺀다", () => {
  expect(classroomNamesFromRows([{ 강의실: 101 }, { 강의실: " 음악실 " }, { 비고: "x" }])).toEqual(["101", "음악실"]);
});

test("첫 줄이 빈 열도 읽고, 머리글 없는 열은 뺀다", () => {
  expect(subjectsFromRows([{ 과목: "대수", 영어: "", __EMPTY: "x" }, { 과목: "문학", 영어: "Literature" }])).toEqual({
    label: ["과목", "영어"],
    data: [["대수", ""], ["문학", "Literature"]],
  });
});

test("교과목의 숫자 칸도 글자로, 빈 줄은 뺀다", () => {
  expect(subjectsFromRows([{ 교과: "수학", 학점: 3 }, { 교과: "", 학점: "" }])).toEqual({
    label: ["교과", "학점"],
    data: [["수학", "3"]],
  });
});
