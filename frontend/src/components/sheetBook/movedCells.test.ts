import { rereadMovedCell } from "./movedCells";

const setUp = ({ visible = false, row = 2 } = {}) => {
  let run = (_command: { id: string }) => {};
  const refreshEditCellState = jest.fn();
  const bridge = { isVisible: () => ({ visible }), getEditLocation: () => ({ row, column: 0 }), refreshEditCellState };
  rereadMovedCell(
    { onCommandExecuted: (listener) => ((run = listener), { dispose: () => {} }) },
    () => bridge,
    (at) => at < 10,
  );
  const execute = async (...ids: string[]) => {
    ids.forEach((id) => run({ id }));
    await Promise.resolve();
    return refreshEditCellState.mock.calls.length;
  };
  return execute;
};

it("정렬한 뒤와 되돌린 뒤에 고른 칸을 다시 읽는다", async () => {
  const execute = setUp();
  expect(await execute("sheet.mutation.reorder-range")).toBe(1);
  expect(await execute("sheet.mutation.remove-rows")).toBe(2);
  expect(await execute("sheet.mutation.set-style", "sheet.command.sort-range")).toBe(2);
});

it("칸에 치는 중이거나 고른 칸이 시트에서 없어졌으면 두었다 읽는다", async () => {
  expect(await setUp({ visible: true })("sheet.mutation.reorder-range")).toBe(0);
  expect(await setUp({ row: 10 })("sheet.mutation.remove-rows")).toBe(0);
});
