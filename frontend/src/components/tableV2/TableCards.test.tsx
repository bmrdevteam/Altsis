/** 휴대폰의 카드 보기: 이름 칸을 정해 둔 표만 카드가 되고, 찾기·정렬·선택·누르기는 표와 같다. */
import { fireEvent, render, screen, within } from "@testing-library/react";
import Table, { TTableHeader } from "./Table";

let mockNarrow = true;
jest.mock("hooks/useNarrow", () => ({ __esModule: true, default: () => mockNarrow }));

const ROWS = [
  { _id: "a", name: "나래학교", id: "narae", on: true, extra: { place: "안쪽" } },
  { _id: "b", name: "가람학교", id: "garam", on: false, extra: { place: "바깥" } },
];
const open = jest.fn();
const remove = jest.fn();
const change = jest.fn();
const HEADER: TTableHeader[] = [
  { text: "", key: "checkbox", type: "checkbox" },
  { text: "_id", key: "_id", type: "text" },
  { text: "이름", key: "name", type: "text", card: "title" },
  { text: "ID", key: "id", type: "text", card: "sub" },
  { text: "상태", key: "on", type: "status", card: "badge", status: { true: { text: "켜짐", color: "green", usual: true }, false: { text: "꺼짐", color: "red" } } },
  { text: "자세히", key: "detail", type: "button", card: "open", onClick: open },
  { text: "지우기", key: "remove", type: "button", card: "action", onClick: remove },
];
const draw = (header = HEADER, data: any[] = ROWS) =>
  render(<Table type="object-array" control defaultPageBy={10} data={data} header={header} onChange={change} />);
const cards = () => screen.getAllByRole("listitem");

beforeEach(() => {
  mockNarrow = true;
  [open, remove, change].forEach((mock) => mock.mockReset());
});

it("넓은 화면과, 이름 칸을 정하지 않은 표는 그대로 표다", () => {
  mockNarrow = false;
  draw().unmount();
  mockNarrow = true;
  draw(HEADER.map(({ card, ...column }) => column));
  expect(screen.queryByRole("listitem")).toBeNull();
  expect(screen.getByRole("columnheader", { name: "_id" })).toBeInTheDocument();
});

it("찾기 칸과 쪽 넘기기는 옆으로 넘기는 상자 밖에 있어 표와 함께 밀리지 않는다", () => {
  mockNarrow = false;
  const { container } = draw();
  const scroller = container.querySelector(".table_container")!;
  expect(scroller).toContainElement(screen.getByRole("columnheader", { name: "_id" }));
  expect(scroller).not.toContainElement(container.querySelector<HTMLElement>("[data-pager]"));
  expect(scroller).not.toContainElement(container.querySelector<HTMLElement>("input.search"));
  fireEvent.click(screen.getByRole("button", { name: "더 보기" }));
  expect(screen.getByRole("button", { name: "CSV로 다운로드" })).toBeInTheDocument();
});

it("카드에는 정해 둔 칸만 있고, 누르면 되살린 줄을 넘긴다", () => {
  draw();
  // 보통 상태는 적지 않는다
  expect(cards()[0]).toHaveTextContent(/^나래학교narae지우기$/);
  expect(cards()[1]).toHaveTextContent(/^가람학교garam꺼짐지우기$/);
  expect(screen.queryByRole("columnheader")).toBeNull();
  fireEvent.click(within(cards()[0]).getByRole("button", { name: /나래학교/ }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ _id: "a", extra: { place: "안쪽" } }));
  fireEvent.click(within(cards()[1]).getByRole("button", { name: "지우기" }));
  expect(remove).toHaveBeenCalledWith(expect.objectContaining({ _id: "b" }));
  expect(open).toHaveBeenCalledTimes(1);
});

it("찾기는 표와 같다", () => {
  draw();
  fireEvent.change(screen.getByRole("textbox", { name: "" }), { target: { value: "나래" } });
  expect(cards()).toHaveLength(1);
});

it("하나씩, 한꺼번에 고르면 표와 같은 값을 알린다", () => {
  draw(HEADER, ROWS.map((row) => ({ ...row })));
  const checked = () => change.mock.calls[change.mock.calls.length - 1][0].filter((row: any) => row.tableRowChecked).map((row: any) => row._id);
  fireEvent.click(screen.getByRole("checkbox", { name: "가람학교" }));
  expect(checked()).toEqual(["b"]);
  expect(screen.getByRole("checkbox", { name: "가람학교" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(screen.getByRole("checkbox", { name: "전체 선택" }));
  expect(checked()).toEqual([]);
  fireEvent.click(screen.getByRole("checkbox", { name: "전체 선택" }));
  expect(checked()).toEqual(["a", "b"]);
});

it("고르는 표에서는 줄의 글을 눌러도 고르고, 단추 칸은 단추 일만 한다", () => {
  mockNarrow = false;
  draw(HEADER, ROWS.map((row) => ({ ...row })));
  fireEvent.click(screen.getByText("가람학교"));
  expect(screen.getByRole("checkbox", { name: "가람학교" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(screen.getByText("가람학교"));
  expect(screen.getByRole("checkbox", { name: "가람학교" })).toHaveAttribute("aria-checked", "false");
  fireEvent.click(screen.getAllByRole("button", { name: "지우기" })[0]);
  expect(remove).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("checkbox", { name: "나래학교" })).toHaveAttribute("aria-checked", "false");
});

it("한 쪽이면 쪽 넘기기와 정렬을 숨기고, 여러 쪽이면 보인다", () => {
  const many = [...Array.from({ length: 12 }, (_, i) => ({ ...ROWS[0], _id: `r${i}` })), ROWS[1]];
  const { container, unmount } = draw();
  expect(container.querySelector(".pager")).toHaveAttribute("hidden");
  expect(screen.queryByRole("button", { name: "이름" })).toBeNull();
  unmount();
  const next = draw(HEADER, many);
  expect(next.container.querySelector(".pager")).not.toHaveAttribute("hidden");
  expect(cards()).toHaveLength(10);
  fireEvent.click(screen.getByRole("button", { name: "이름" }));
  expect(cards()[0]).toHaveTextContent("가람학교");
  expect(screen.getByRole("button", { name: "이름" })).toHaveAttribute("aria-pressed", "true");
});

it("누를 수 있는 상태는 카드에서도 단추이고, 이름 칸에 할 일이 있으면 카드를 눌러 연다", () => {
  const apply = jest.fn();
  const go = jest.fn();
  draw([
    { text: "신청", key: "on", type: "status", card: "badge", status: { true: { text: "신청", color: "green", onClick: apply }, false: { text: "마감", color: "red" } } },
    { text: "이름", key: "name", type: "text", card: "title", onClick: go },
    { text: "ID", key: "id", type: "text", card: "sub", cardText: (row) => `${row.id} 번` },
  ]);
  expect(cards()[0]).toHaveTextContent("narae 번");
  fireEvent.click(within(cards()[0]).getByRole("button", { name: "신청" }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ _id: "a" }));
  expect(go).not.toHaveBeenCalled();
  expect(within(cards()[1]).queryByRole("button", { name: "마감" })).toBeNull();
  fireEvent.click(within(cards()[1]).getByRole("button", { name: /가람학교/ }));
  expect(go).toHaveBeenCalledWith(expect.objectContaining({ _id: "b" }));
});
