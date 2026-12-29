import { fireEvent, render, screen, within } from "@testing-library/react";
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

test("링크를 누르면 주소나 다른 시트로 가고, 열 수 없는 주소는 글로만 보인다", () => {
  const linked = book();
  const cells = linked.sheets.s1.cellData;
  cells[0][0].custom = { link: { url: "https://a.kr" } };
  cells[0][1].custom = { link: { url: ["javascript", "alert(1)"].join(":") } };
  cells[1][0].custom = { link: { sheet: "s2" } };
  render(<SheetView book={linked} />);
  expect(screen.getByRole("link", { name: "항목" })).toHaveAttribute("rel", expect.stringContaining("noopener"));
  expect(screen.queryByRole("link", { name: "금액" })).toBeNull();
  expect(screen.getByText("금액")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "간식" }));
  expect(screen.getByRole("tab", { name: "명단" })).toHaveAttribute("aria-selected", "true");
});

test("메모와 그림을 그 칸에 보이고, 글이 없는 줄에 있어도 빠뜨리지 않는다", () => {
  const one = book();
  one.sheets.s1.notes = [{ row: 0, column: 0, text: "올해 것만" }];
  one.sheets.s1.pictures = [{ id: "p", src: "data:image/png;base64,AA==", row: 5, column: 3, x: 4, y: 2, width: 90, height: 60 }];
  render(<SheetView book={one} />);
  expect(screen.getByRole("note", { hidden: true })).toHaveTextContent("올해 것만");
  expect(screen.getByAltText("")).toHaveStyle({ left: "4px", width: "90px" });
});

test("인쇄는 시트에 정한 방향·되풀이할 줄·칸 선·너비를 따른다", () => {
  const one = book();
  one.sheets.s1.print = { landscape: true, head: 1, lines: false, fit: true };
  one.sheets.s1.columnData = { 0: { w: 2094 } };
  const { rerender } = render(<SheetView book={one} whole />);
  const page = () => screen.getByRole("region", { name: "예산" });
  expect(page()).toHaveAttribute("data-paper", "landscape");
  const table = within(page()).getByRole("table");
  // 열 이름의 묶음, 되풀이할 줄, 나머지
  const groups = () => within(within(page()).getByRole("table")).getAllByRole("rowgroup");
  expect(groups()).toHaveLength(3);
  expect(groups()[1]).toHaveTextContent("항목");
  expect(table).toHaveAttribute("data-lines", "false");
  expect(table.getAttribute("data-fit")).toBe("true");
  rerender(<SheetView book={one} />);
  expect(page()).not.toHaveAttribute("data-paper");
  expect(groups()).toHaveLength(2);
});
