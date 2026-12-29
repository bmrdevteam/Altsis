import { act, fireEvent, render, screen } from "@testing-library/react";
import SheetRibbon from "./SheetRibbon";
import type { TSheetState, TSheetTools } from "./sheetTools";

const START: TSheetState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  font: "맑은 고딕",
  size: 11,
  align: 0,
  wrap: false,
  merged: false,
  pattern: "",
  painting: false,
  gridlines: true,
  frozen: false,
  filtered: false,
  linked: false,
  noted: false,
  validated: false,
  print: {},
  chart: null,
  zoom: 100,
  canUndo: false,
  canRedo: false,
};

const asks = { onLink: jest.fn(), onPicture: jest.fn(), onChart: jest.fn() };

/** 엔진 대신 부른 일만 적어 두는 도구 */
const fakeTools = () => {
  let state = START;
  const listeners = new Set<() => void>();
  const names = ["undo", "bold", "font", "pattern", "moreDecimals", "border", "sort", "filter", "addCondition", "clearConditions", "insertRow", "addFunction", "freeze", "zoom", "note", "validation", "setValidation", "setPrint"] as const;
  const calls = Object.fromEntries(names.map((name) => [name, jest.fn(() => (name === "sort" ? true : undefined))])) as Record<(typeof names)[number], jest.Mock>;
  const tools = {
    ...calls,
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  } as unknown as TSheetTools;
  const become = (next: Partial<TSheetState>) =>
    act(() => {
      state = { ...state, ...next };
      listeners.forEach((listener) => listener());
    });
  return { tools, calls, become };
};
const open = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const button = (name: string) => screen.getByRole("button", { name });
const choose = (name: string, value: string) => fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } });

test("차트를 고르면 「차트」 탭이 열리고, 벗어나면 쓰던 탭으로 돌아온다", () => {
  const { tools, become } = fakeTools();
  render(<SheetRibbon tools={tools} {...asks} />);
  open("삽입");
  fireEvent.click(button("차트"));
  expect(asks.onChart).toHaveBeenCalledTimes(1);
  become({ chart: "c1" });
  expect(screen.getByRole("tab", { name: "차트" })).toHaveAttribute("aria-selected", "true");
  expect(button("차트 삭제")).toBeInTheDocument();
  become({ chart: null });
  expect(screen.getByRole("tab", { name: "삽입" })).toHaveAttribute("aria-selected", "true");
});

test("고른 칸의 모양을 따라 단추가 켜지고, 되돌릴 것이 있을 때만 되돌리기를 쓴다", () => {
  const { tools, calls, become } = fakeTools();
  render(<SheetRibbon tools={tools} {...asks} />);
  expect(button("굵게")).toHaveAttribute("aria-pressed", "false");
  expect(button("실행 취소")).toBeDisabled();
  become({ bold: true, size: 13, canUndo: true });
  expect(button("굵게")).toHaveAttribute("aria-pressed", "true");
  // 목록에 없는 크기도 보인다
  expect(screen.getByRole("combobox", { name: "글자 크기" })).toHaveValue("13");
  fireEvent.click(button("실행 취소"));
  expect(calls.undo).toHaveBeenCalled();
});

test("표시 형식과 테두리를 목록에서 고른다", () => {
  const { tools, calls } = fakeTools();
  render(<SheetRibbon tools={tools} {...asks} />);
  choose("표시 형식", "percent");
  choose("표시 형식", "more");
  choose("테두리", "outside");
  expect(calls.pattern).toHaveBeenCalledWith("0%");
  expect(calls.moreDecimals).toHaveBeenCalled();
  expect(calls.border).toHaveBeenCalledWith("outside");
});

test("삽입·수식·데이터·보기의 도구가 엔진에 닿는다", () => {
  const { tools, calls } = fakeTools();
  const alert = jest.spyOn(window, "alert").mockImplementation(() => undefined);
  render(<SheetRibbon tools={tools} {...asks} />);
  open("삽입");
  fireEvent.click(button("아래에 행 추가"));
  expect(calls.insertRow).toHaveBeenCalledWith(true);
  open("수식");
  fireEvent.click(button("평균"));
  expect(calls.addFunction).toHaveBeenCalledWith("AVERAGE");
  open("데이터");
  fireEvent.click(button("오름차순"));
  expect(calls.sort).toHaveBeenCalledWith(true);
  expect(alert).not.toHaveBeenCalled();
  calls.sort.mockReturnValueOnce(false);
  fireEvent.click(button("내림차순"));
  expect(alert).toHaveBeenCalledWith(expect.stringContaining("합친 칸"));
  open("보기");
  expect(screen.queryByText("고정 풀기")).toBeNull();
  choose("틀 고정", "row");
  choose("배율", "150%");
  expect(calls.freeze).toHaveBeenCalledWith("row");
  expect(calls.zoom).toHaveBeenCalledWith(150);
  alert.mockRestore();
});

test("조건부 색은 값을 적어야 칠할 수 있고, 칠하면 판이 닫힌다", () => {
  const { tools, calls } = fakeTools();
  render(<SheetRibbon tools={tools} {...asks} />);
  open("데이터");
  fireEvent.click(button("조건부 색"));
  expect(button("칠하기")).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: "값" }), { target: { value: "1,000" } });
  fireEvent.click(button("칠하기"));
  expect(calls.addCondition).toHaveBeenCalledWith(
    expect.objectContaining({ type: "highlightCell", subType: "number", operator: "greaterThan", value: 1000 }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(button("조건부 색"));
  fireEvent.click(button("모두 지우기"));
  expect(calls.clearConditions).toHaveBeenCalledWith(true);
});

test("시트가 열리기 전에는 홈과 파일 자리만 있다", () => {
  render(<SheetRibbon tools={null} />);
  expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["홈"]);
});

test("사진·링크·메모와 입력 제한을 시키고, 고른 칸에 있으면 켜져 보인다", () => {
  const { tools, calls, become } = fakeTools();
  calls.validation.mockReturnValue(null);
  render(<SheetRibbon tools={tools} {...asks} />);
  open("삽입");
  become({ linked: true });
  expect(button("링크")).toHaveAttribute("aria-pressed", "true");
  for (const name of ["링크", "사진", "메모"]) fireEvent.click(button(name));
  expect([asks.onLink, asks.onPicture, calls.note].map((call) => call.mock.calls.length)).toEqual([1, 1, 1]);
  open("데이터");
  fireEvent.click(button("입력 제한"));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "가\n나" } });
  fireEvent.click(button("적용"));
  expect(calls.setValidation).toHaveBeenCalledWith({ type: "list", formula1: "가,나" });
  expect(screen.queryByRole("textbox")).toBeNull();
});
