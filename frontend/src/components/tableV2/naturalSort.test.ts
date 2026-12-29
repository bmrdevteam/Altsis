import { sortRowsBy } from "./naturalSort";

test("수강/정원은 수로 정렬한다(#2559)", () => {
  const rows = ["0/20", "0/5", "14/20", "16/20", "17/20", "2/10"].map((count_limit) => ({ count_limit }));
  expect(sortRowsBy(rows, "count_limit").map((r) => r.count_limit)).toEqual(["0/5", "0/20", "2/10", "14/20", "16/20", "17/20"]);
});

test("빈 값은 맨 뒤, 글자는 가나다 순", () => {
  const rows = [{ k: "" }, { k: "나" }, { k: "가" }, { k: 3 }, { k: 10 }];
  expect(sortRowsBy(rows, "k").map((r) => r.k)).toEqual([3, 10, "가", "나", ""]);
});
