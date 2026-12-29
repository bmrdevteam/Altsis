import { boardListTabKeys } from "./boardListTabs";

it("드라이브 탭은 켠 학원에서만 보드 바로 오른쪽에 있다", () => {
  expect(boardListTabKeys(true)).toEqual(["boards", "materials", "todos"]);
  expect(boardListTabKeys(false)).toEqual(["boards", "todos"]);
});
