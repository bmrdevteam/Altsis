import { editorsOf, othersOf } from "./useArchivePresence";

const cell = (rowId: string) => ({ archive: "a1", rowId, field: "내용" });

test("나를 빼고, 창을 여럿 연 사람은 고치는 칸이 있는 쪽 하나로 센다", () => {
  const people = othersOf(
    [
      { userId: "me", userName: "나", cell: cell("r1") },
      { userId: "t2", userName: "이교사", cell: null },
      { userId: "t2", userName: "이교사", cell: cell("r2") },
      { userId: "t1", userName: "박교사", cell: null },
    ],
    "me"
  );
  expect(people.map((one) => [one.userName, one.cell?.rowId])).toEqual([["박교사", undefined], ["이교사", "r2"]]);
  expect(editorsOf(people)).toEqual(new Map([["a1:r2", { 내용: { name: "이교사", tone: 1 } }]]));
});

test("단일 기록은 학생의 기록 하나가 줄이다", () => {
  const [one] = othersOf([{ userId: "t1", userName: "박교사", cell: cell("") }], "me");
  expect(Array.from(editorsOf([one]).keys())).toEqual(["a1"]);
});
