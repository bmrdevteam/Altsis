import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { RibbonHostProvider, TRibbonHost } from "components/editorRibbon/ribbonHost";
import { bookOfTables } from "components/sheetBook/book";
import { saveBlob } from "utils/saveBlob";
import { printArea } from "utils/printArea";
import SourceEditor, { TSourceHandle } from "./SourceEditor";

const mockBook = (rows: string[][]) => bookOfTables([{ name: "점수", rows }], "시트1");
const mockRead = jest.fn();

jest.mock("components/deck/DeckEditor", () => () => null);
jest.mock("components/deck/DeckView", () => () => null);
jest.mock("components/sitePage/SiteEditor", () => () => null);
jest.mock("utils/saveBlob", () => ({ saveBlob: jest.fn() }));
jest.mock("utils/printArea", () => ({ printArea: jest.fn() }));
jest.mock("components/sheetBook/SheetEditor", () => {
  const { forwardRef, useImperativeHandle, useState } = require("react");
  const { useRibbonHost } = require("components/editorRibbon/ribbonHost");
  return forwardRef((_: object, ref: unknown) => {
    const { file, trail } = useRibbonHost();
    const [mounted] = useState(() => String(Math.random()));
    useImperativeHandle(ref, () => ({ read: mockRead }));
    return (
      <>
        <i data-testid="editor">{mounted}</i>
        {file}
        {trail}
      </>
    );
  });
});

const open = (host: TRibbonHost = {}) => {
  const ref = createRef<TSourceHandle>();
  const view = render(
    <RibbonHostProvider value={{ title: "3월 점수", file: <button>파일 불러오기</button>, ...host }}>
      <SourceEditor ref={ref} mode="sheet" content={mockBook([["처음"]])} className="pane" onEdit={jest.fn()} />
    </RibbonHostProvider>,
  );
  return { ref, ...view };
};
const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockRead.mockResolvedValue(mockBook([["지금 고친 글"]]));
});

test("화면이 준 파일 도구 뒤에 인쇄와 내려받기를 더하고, 고치던 내용을 문서 이름으로 받는다", async () => {
  const { ref } = open();
  expect(button("파일 불러오기")).toBeInTheDocument();
  expect(ref.current?.read).toBe(mockRead);
  fireEvent.click(button("Excel"));
  await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(File), "3월 점수.xlsx"));
  expect(mockRead).toHaveBeenCalled();
});

test("인쇄는 지금 내용을 화면 밖에 그려 하고, 끝나면 치운다", async () => {
  open();
  fireEvent.click(button("인쇄"));
  await waitFor(() => expect(printArea).toHaveBeenCalled());
  const [box, options] = (printArea as jest.Mock).mock.calls[0];
  expect(box).toHaveTextContent("지금 고친 글");
  expect(options.title).toBe("3월 점수");
  expect(button("인쇄")).toBeDisabled();
  act(() => options.onComplete());
  expect(screen.queryByText("지금 고친 글")).toBeNull();
  expect(button("인쇄")).toBeEnabled();
});

test("전체 화면은 작은 칸에만 있고, 펴고 접어도 편집기를 새로 열지 않는다", () => {
  const onSave = jest.fn();
  open({ expandable: true, onSave });
  const before = screen.getByTestId("editor").textContent;
  fireEvent.click(button("전체 화면"));
  expect(screen.getByText("3월 점수")).toBeInTheDocument();
  fireEvent.click(button("저장"));
  expect(onSave).toHaveBeenCalled();
  // Esc는 편집기가 쓴다
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.click(button("나가기"));
  expect(screen.queryByRole("button", { name: "나가기" })).toBeNull();
  expect(screen.getByTestId("editor").textContent).toBe(before);
});

test("이미 화면을 채운 곳에는 전체 화면이 없다", () => {
  open();
  expect(screen.queryByRole("button", { name: "전체 화면" })).toBeNull();
});
