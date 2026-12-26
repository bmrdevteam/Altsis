import { fireEvent, render, screen } from "@testing-library/react";
import { bookOfTables, TBook } from "./book";
import SheetFile from "./SheetFile";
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

test("받지 못하면 다시 시도할 수 있고, 엑셀이 아니면 까닭을 말한다", async () => {
  const silent = jest.spyOn(console, "error").mockImplementation(() => undefined);
  const load = jest.fn().mockRejectedValueOnce(new Error("끊김")).mockResolvedValue(new ArrayBuffer(4));
  render(<SheetFile source="a" load={load} />);
  fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
  expect(await screen.findByText(/읽을 수 없는 엑셀 파일입니다/)).toBeInTheDocument();
  silent.mockRestore();
});
