import { act, fireEvent, render, screen } from "@testing-library/react";
import type { TAltFormField } from "types/altForm";
import type { TAltSheetRow, TSheetCellChange, TSheetCellSaveResult } from "types/altSheet";
import RecordSheet from "./RecordSheet";
import { fieldColumn, sheetColumn } from "./sheetCells";
import type { TEngineOptions } from "./univerEngine";

/** 엔진은 캔버스라 jsdom에서 못 그린다. 화면과 주고받는 말만 흉내 낸다. */
let engine: TEngineOptions;
const drawn = jest.fn();
const mockMount = (options: TEngineOptions) => {
  engine = options;
  const texts = options.texts.map((line) => line.slice());
  setTimeout(options.onReady, 0);
  return {
    setCells: (cells: { row: number; col: number; text: string }[]) => {
      cells.forEach((c) => (texts[c.row][c.col] = c.text));
      if (cells.length) drawn(cells);
    },
    write: jest.fn(),
    textsNow: () => texts,
    select: jest.fn(),
    undo: jest.fn(),
    redo: jest.fn(),
    setFrozen: jest.fn(),
    endEditing: jest.fn(),
    dispose: jest.fn(),
  };
};
jest.mock("./univerEngine", () => ({ mountUniver: (options: TEngineOptions) => mockMount(options) }));

const field = (id: string, type: string) => fieldColumn({ _id: id, label: id, type } as unknown as TAltFormField);
const columns = [sheetColumn("_respondent", "응답자"), field("topic", "text"), field("point", "number")];
const rows = ["r1", "r2"].map((id) => ({ _id: id, data: { topic: "처음", point: 1 } } as unknown as TAltSheetRow));

const setup = async (save: (c: TSheetCellChange[]) => Promise<TSheetCellSaveResult>) => {
  const onCells = jest.fn();
  const onActiveRow = jest.fn();
  const unsavedRef = { current: () => "none" as "none" | "pending" | "invalid" };
  render(
    <RecordSheet
      columns={columns}
      rows={rows}
      lockedText={() => "이름"}
      save={save}
      onCells={onCells}
      onRowsGone={jest.fn()}
      activeRowId="r1"
      onActiveRow={onActiveRow}
      panelOpen
      onTogglePanel={jest.fn()}
      unsavedRef={unsavedRef}
      onEngineFail={(error) => { throw error; }}
    />
  );
  await settle();
  drawn.mockClear();
  return { onCells, onActiveRow, unsavedRef };
};
const settle = (ms = 20) => act(async () => { await new Promise((ok) => setTimeout(ok, ms)); });
const edit = (row: number, col: number, text: string, before = "처음") => act(() => engine.onEdits([{ row, col, text, before }]));
const none = { saved: [], conflicts: [], invalid: [] };

test("잠긴 열은 되돌리고, 못 넣는 값은 빨갛게 두고 저장하지 않는다", async () => {
  const save = jest.fn(async () => none);
  const { unsavedRef } = await setup(save);
  edit(0, 0, "바꿈", "이름");
  expect(drawn).toHaveBeenLastCalledWith([{ row: 0, col: 0, text: "이름" }]);
  edit(0, 2, "많이", "1");
  expect(drawn).toHaveBeenLastCalledWith([{ row: 0, col: 2, text: "많이", invalid: true }]);
  expect(screen.getByRole("button", { name: "확인 1" })).toBeTruthy();
  expect(unsavedRef.current()).toBe("invalid");
  edit(0, 2, "1", "많이");
  expect(screen.queryByRole("button", { name: "확인 1" })).toBeNull();
  await settle(600);
  expect(save).not.toHaveBeenCalled(); // 처음 값으로 돌아왔으니 보낼 것이 없다
});

test("남이 먼저 고친 칸은 서버 값으로 되돌리고 알린다", async () => {
  const save = jest.fn(async (changes: TSheetCellChange[]) => ({
    ...none,
    conflicts: changes.map(({ row, field: f }) => ({ row, field: f, value: "남의 값" })),
  }));
  const { onCells } = await setup(save);
  edit(1, 1, "내 값");
  await settle(700);
  expect(save).toHaveBeenCalledWith([{ row: "r2", field: "topic", value: "내 값", base: "처음" }]);
  expect(drawn).toHaveBeenLastCalledWith([{ row: 1, col: 1, text: "남의 값", invalid: false }]);
  expect(onCells).toHaveBeenCalledWith([{ row: "r2", field: "topic", value: "남의 값" }]);
  fireEvent.click(screen.getByRole("button", { name: "충돌 1" }));
  expect(screen.queryByRole("button", { name: "충돌 1" })).toBeNull();
});

test("다른 줄을 고르면 옆의 응답이 따라간다", async () => {
  const { onActiveRow } = await setup(async () => none);
  act(() => engine.onSelect({ top: 1, left: 1, bottom: 1, right: 2 }, { row: 1, col: 1 }));
  expect(onActiveRow).toHaveBeenCalledWith("r2");
  expect(screen.getByText("개수 2")).toBeTruthy();
});
