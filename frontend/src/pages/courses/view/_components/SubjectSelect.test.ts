import { subjectOptions } from "./SubjectSelect";

const rows = [
  ["과학", "물리"],
  ["과학", "화학"],
  ["국어", "문학"],
];

test("선택지는 교과목 자료와 고른 값에서 바로 계산한다(#2555)", () => {
  expect(subjectOptions(rows, [], 0).map((o) => o.value)).toEqual(["", "과학", "국어"]);
  expect(subjectOptions(rows, ["과학"], 1).map((o) => o.value)).toEqual(["", "물리", "화학"]);
  expect(subjectOptions([], [], 0)).toEqual([{ text: "", value: "" }]);
});
