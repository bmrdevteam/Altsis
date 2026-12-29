import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import DeckChartDialog from "./DeckChartDialog";
import DeckNotes, { TNotesHandle } from "./DeckNotes";
import type { DeckController } from "./deckBundle";

test("차트의 종류와 자료를 고치고, 복사한 표를 붙인다", () => {
  const onPick = jest.fn();
  render(<DeckChartDialog chart={{ kind: "bar", title: "참가", categories: ["1반"], series: [{ name: "명", values: [3] }] }} onPick={onPick} onClose={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("차트 종류"), { target: { value: "pie" } });
  fireEvent.paste(screen.getByDisplayValue("1반"), { clipboardData: { getData: () => "가\t4\n나\t6" } });
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  expect(onPick).toHaveBeenCalledWith({ kind: "pie", title: "참가", categories: ["가", "나"], series: [{ name: "명", values: [4, 6] }] });
});

test("메모는 칸을 떠나거나 쪽을 옮기거나 저장할 때 그 쪽에 한 번 들어간다", () => {
  const setNotes = jest.fn();
  const deck = { notes: (page: number) => `메모 ${page}`, setNotes } as unknown as DeckController;
  const ref = createRef<TNotesHandle>();
  const { rerender } = render(<DeckNotes ref={ref} deck={deck} page={0} />);
  const box = screen.getByLabelText("발표자 메모");
  fireEvent.change(box, { target: { value: "인" } });
  fireEvent.change(box, { target: { value: "인사" } });
  expect(setNotes).not.toHaveBeenCalled();
  rerender(<DeckNotes ref={ref} deck={deck} page={1} />);
  expect(setNotes.mock.calls).toEqual([["인사", 0]]);
  expect(box).toHaveValue("메모 1");
  fireEvent.change(box, { target: { value: "끝" } });
  ref.current?.settle();
  fireEvent.blur(box);
  expect(setNotes.mock.calls).toEqual([["인사", 0], ["끝", 1]]);
});
