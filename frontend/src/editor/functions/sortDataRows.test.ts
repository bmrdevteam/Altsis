import { sortDataRows } from "./sortDataRows";

const row = (교과: any, 학년: any) => ({ 교과, 학년 });
const shown = (rows: any[]) => rows.map((r) => `${r.교과 ?? ""}${r.학년 ?? ""}`);

test("앞에 둘 것이 있어도 위 조건부터 차례로 본다", () => {
  const rows = [row("영어", 2), row("국어", 2), row("미술", 1), row("영어", 1), row("국어", 1)];
  const byGradeThenSubject = [
    { by: "학년", order: "asc", priority: "" },
    { by: "교과", order: "asc", priority: "국어/영어" },
  ];
  expect(shown(sortDataRows(rows, byGradeThenSubject))).toEqual(["국어1", "영어1", "미술1", "국어2", "영어2"]);
});

test("앞에 둘 것이 여러 조건에 있어도 섞이지 않는다", () => {
  const rows = [row("영어", "3"), row("국어", "1"), row("영어", "1"), row("국어", "3")];
  const orders = [
    { by: "교과", order: "asc", priority: "국어/영어" },
    { by: "학년", order: "asc", priority: "3" },
  ];
  expect(shown(sortDataRows(rows, orders))).toEqual(["국어3", "국어1", "영어3", "영어1"]);
});

test("내림차순이면 적은 차례의 반대로, 적지 않은 값은 늘 뒤에 온다", () => {
  const rows = [row("미술", ""), row("국어", ""), row("수학", ""), row("영어", "")];
  const orders = [{ by: "교과", order: "desc", priority: " 국어 / 수학 // 영어" }];
  expect(shown(sortDataRows(rows, orders))).toEqual(["영어", "수학", "국어", "미술"]);
});

test("수는 수로 견주고, 수와 글자가 섞이면 글자로 견준다. 빈칸은 맨 앞이다", () => {
  expect(shown(sortDataRows([row("", 10), row("", 9), row("", null)], [{ by: "학년", order: "asc" }]))).toEqual(["", "9", "10"]);
  expect(shown(sortDataRows([row("", 10), row("", 9), row("", null)], [{ by: "학년", order: "desc" }]))).toEqual(["10", "9", ""]);
  expect(shown(sortDataRows([row("", "나"), row("", undefined), row("", 3)], [{ by: "학년", order: "asc" }]))).toEqual(["", "3", "나"]);
});

test("조건이 없으면 그대로, 줄이 아니면 빈 목록", () => {
  const rows = [row("나", 1), row("가", 1)];
  expect(sortDataRows(rows, undefined)).toEqual(rows);
  expect(sortDataRows(rows, [])).toEqual(rows);
  expect(sortDataRows(undefined, [{ by: "교과" }])).toEqual([]);
});

test("글로 저장된 점수도 수로 견준다", () => {
  const order = [{ by: "학년", order: "asc" }];
  expect(shown(sortDataRows([row("", "100"), row("", "9"), row("", ""), row("", "95.5")], order))).toEqual(["", "9", "95.5", "100"]);
  expect(shown(sortDataRows([row("", "1,200"), row("", "900")], order))).toEqual(["900", "1,200"]);
  expect(shown(sortDataRows([row("", "100"), row("", "9"), row("", "P")], order))).toEqual(["100", "9", "P"]);
});
