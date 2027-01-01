import { reorderIds, sortByItemOrder, syncItemOrder } from "./goalItemOrder";

describe("syncItemOrder", () => {
  test("keeps stored order and appends new enabled ids", () => {
    expect(
      syncItemOrder(
        ["b", "a", "gone"],
        ["a", "b", "c"]
      )
    ).toEqual(["b", "a", "c"]);
  });

  test("새로 켠 항목은 같은 묶음 곁에 두고, 사람이 정한 순서는 지킨다", () => {
    const enabled = ["enrolled:과목", "enrolled:eval:자기평가", "enrolled:eval:세특", "archive:독서", "archive:봉사", "board:할 일"];
    expect(syncItemOrder(["board:할 일", "archive:봉사", "enrolled:과목", "enrolled:eval:자기평가"], enabled)).toEqual([
      "board:할 일",
      "archive:독서",
      "archive:봉사",
      "enrolled:과목",
      "enrolled:eval:자기평가",
      "enrolled:eval:세특",
    ]);
  });

  test("empty stored → catalog order", () => {
    expect(syncItemOrder([], ["a", "b"])).toEqual(["a", "b"]);
    expect(syncItemOrder(null, ["a"])).toEqual(["a"]);
  });
});

describe("sortByItemOrder", () => {
  test("sorts by order and keeps relative order for unknowns", () => {
    const items = [
      { id: "a" },
      { id: "b" },
      { id: "c" },
      { id: "d" },
    ];
    expect(sortByItemOrder(items, ["c", "a"]).map((i) => i.id)).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });

  test("no order → original", () => {
    const items = [{ id: "a" }, { id: "b" }];
    expect(sortByItemOrder(items, [])).toEqual(items);
  });
});

describe("reorderIds", () => {
  test("moves item to insert index", () => {
    expect(reorderIds(["a", "b", "c", "d"], 0, 3)).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
    expect(reorderIds(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });
});
