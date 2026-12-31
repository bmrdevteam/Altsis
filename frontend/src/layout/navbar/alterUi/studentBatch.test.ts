import { batchKey, defaultStudentBatch, nextStudentBatch, TBatchStudent } from "./studentBatch";

/** 학생 n명. full번째까지는 칸이 다 차 있다. */
const students = (n: number, full: number): TBatchStudent[] =>
  Array.from({ length: n }, (_, i) => ({ studentId: `s${i + 1}`, studentName: `학생${i + 1}`, studentGrade: "", open: i >= full }));
const ids = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `s${from + i}`);

test("빈 칸만 채울 때는 빈 칸이 있는 학생부터 고른다", () => {
  expect(defaultStudentBatch(students(12, 8), true)).toEqual(ids(9, 12));
  expect(defaultStudentBatch(students(20, 2), true)).toEqual(ids(3, 10));
});

test("덮어쓰거나 모두 찼으면 앞에서부터 고른다", () => {
  expect(defaultStudentBatch(students(12, 8), false)).toEqual(ids(1, 8));
  expect(defaultStudentBatch(students(12, 12), true)).toEqual(ids(1, 8));
});

test("고른 학생을 다 채웠으면 다음 학생들로 넘어가고, 빈 칸이 남았으면 그대로 둔다", () => {
  expect(nextStudentBatch(ids(1, 8), students(12, 8), true)).toEqual(ids(9, 12));
  expect(nextStudentBatch(ids(7, 9), students(12, 8), true)).toEqual(ids(7, 9));
  expect(nextStudentBatch(ids(1, 3), students(12, 8), false)).toEqual(ids(1, 3));
  expect(nextStudentBatch(["없는 학생"], students(12, 0), true)).toEqual(ids(1, 8));
});

test("빈 칸이 채워지면 후보가 바뀐 것으로 본다", () => {
  expect(batchKey(students(3, 1))).not.toBe(batchKey(students(3, 2)));
});
