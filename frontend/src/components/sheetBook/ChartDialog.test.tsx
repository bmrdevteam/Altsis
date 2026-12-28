import { fireEvent, render, screen } from "@testing-library/react";
import { bookOfTables, TBookRange } from "./book";
import ChartDialog from "./ChartDialog";
import { chartDataIn, refsOfRange } from "./chart";
import SheetChart from "./SheetChart";

const book = bookOfTables([{ name: "표", rows: [["월", "가온", "나래"], ["3월", "1", "3"], ["4월", "2", "4"], ["5월", "", "5"]] }], "표");
const tools = () => ({
  pickedChart: () => null,
  chartRange: () => ({ startRow: 0, startColumn: 0, endRow: 3, endColumn: 2 }),
  chartRefs: (range: TBookRange, _?: string, byRow?: boolean) => refsOfRange(range, (r, c) => (book.sheets.s1.cellData[r]?.[c]?.v as string | number) ?? null, byRow),
  chartPreview: (source: any) => chartDataIn(book, book.sheets.s1, source),
  putChart: jest.fn(),
});

test("고른 표로 그려 보이고, 종류와 범위를 바꿔 넣는다", () => {
  const made = tools();
  render(<ChartDialog tools={made} onClose={jest.fn()} />);
  const range = screen.getByRole("textbox", { name: "자료 범위" });
  expect(range).toHaveValue("A1:C4");
  expect(screen.getByText("나래 · 5월 · 5")).toBeInTheDocument();
  fireEvent.change(range, { target: { value: "A1:" } });
  expect(screen.getByRole("button", { name: "적용" })).toBeDisabled();
  fireEvent.change(range, { target: { value: "A1:B3" } });
  fireEvent.change(screen.getByRole("combobox", { name: "차트 종류" }), { target: { value: "line" } });
  fireEvent.change(screen.getByRole("textbox", { name: "차트 제목" }), { target: { value: " 독서 " } });
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  expect(made.putChart).toHaveBeenCalledWith(expect.objectContaining({ kind: "line", title: "독서" }));
  expect(made.putChart.mock.calls[0][0].series).toHaveLength(1);
});

test("줄마다 한 계열로 뒤집는다", () => {
  const made = tools();
  render(<ChartDialog tools={made} onClose={jest.fn()} />);
  fireEvent.click(screen.getByRole("checkbox", { name: "줄마다 한 계열" }));
  expect(screen.getByText("3월 · 나래 · 3")).toBeInTheDocument();
});

test("숫자가 없으면 그렇다고 알리고, 원 차트는 몫을 적는다", () => {
  const { rerender } = render(<SheetChart kind="bar" title="" data={{ categories: ["가"], series: [{ name: "", values: [null] }] }} width={400} height={240} />);
  expect(screen.getByText("그릴 숫자가 없습니다")).toBeInTheDocument();
  rerender(<SheetChart kind="pie" title="몫" data={{ categories: ["가", "나"], series: [{ name: "", values: [1, 3] }] }} width={400} height={240} />);
  expect(screen.getByRole("img", { name: "몫" })).toHaveTextContent("25%");
});
