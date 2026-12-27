import { fireEvent, render, screen } from "@testing-library/react";
import { bookOfTables, TBook } from "./book";
import SheetView from "./SheetView";

const book = (): TBook => bookOfTables([{ name: "예산", rows: [["항목", "금액"], ["간식", "3000"]] }, { name: "명단", rows: [["김학생"]] }], "시트1");

test("합친 칸을 하나로 그리고, 숨긴 열은 뺀다", () => {
  const merged = book();
  merged.sheets.s1.mergeData = [{ startRow: 0, endRow: 0, startColumn: 0, endColumn: 1 }];
  const { rerender } = render(<SheetView book={merged} />);
  expect(screen.getByRole("cell", { name: "항목" })).toHaveAttribute("colspan", "2");
  expect(screen.queryByText("금액")).toBeNull();

  const hidden = book();
  hidden.sheets.s1.columnData = { 1: { hd: 1 } };
  rerender(<SheetView book={hidden} />);
  expect(screen.queryByText("3000")).toBeNull();
});

test("탭으로 다른 시트를 연다", () => {
  render(<SheetView book={book()} />);
  fireEvent.click(screen.getByRole("tab", { name: "명단" }));
  expect(screen.getByRole("tab", { name: "명단" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("김학생")).toBeInTheDocument();
});

test("줄이 많으면 나눠 보인다", () => {
  const rows = Array.from({ length: 450 }, (_, i) => [`줄${i + 1}`]);
  render(<SheetView book={bookOfTables([{ name: "긴 표", rows }], "시트1")} />);
  expect(screen.queryByText("줄450")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "150줄 더 보기" }));
  expect(screen.getByText("줄450")).toBeInTheDocument();
});

test("조건에 맞는 칸을 칠하고, 걸러진 줄은 보이지 않는다", () => {
  const one = bookOfTables([{ name: "점수", rows: [["가온", "95"], ["나래", "40"], ["다솜", "70"]] }], "시트1");
  one.sheets.s1.conditions = [
    {
      cfId: "a",
      ranges: [{ startRow: 0, endRow: 2, startColumn: 1, endColumn: 1 }],
      stopIfTrue: false,
      rule: { type: "highlightCell", subType: "number", operator: "greaterThan", value: 60, style: { bg: { rgb: "#ffc7ce" } } },
    },
  ];
  one.sheets.s1.filter = { ref: { startRow: 0, endRow: 2, startColumn: 0, endColumn: 1 }, cachedFilteredOut: [2] };
  render(<SheetView book={one} />);
  expect(screen.getByRole("cell", { name: "95" })).toHaveStyle({ background: "#ffc7ce" });
  expect(screen.getByRole("cell", { name: "40" })).not.toHaveStyle({ background: "#ffc7ce" });
  expect(screen.queryByText("다솜")).toBeNull();
});

test("인쇄용은 모든 시트의 모든 줄을 그린다", () => {
  const rows = Array.from({ length: 400 }, (_, r) => [`가${r}`]);
  const book = bookOfTables([{ name: "하나", rows }, { name: "둘", rows: Array.from({ length: 400 }, (_, r) => [`나${r}`]) }], "시트");
  render(<SheetView book={book} whole />);
  expect(screen.getByText("가399")).toBeInTheDocument();
  expect(screen.getByText("나399")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /더 보기/ })).toBeNull();
});
