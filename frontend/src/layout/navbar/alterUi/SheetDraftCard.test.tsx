import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { TAlterPageContext } from "contexts/alterContext";
import type { ChatMessage } from "./chatMessage";
import SheetDraftCard from "./SheetDraftCard";
import { putSourceDraft } from "./sourceDraft";
import type { TAlterSheetDraftResult } from "./types";
import useSourceAutoPut from "./useSourceAutoPut";

// 마크다운 보기는 ESM 묶음을 쓴다. 이 시험은 카드의 줄과 단추만 보므로 글 그대로 그린다.
jest.mock("./DraftRichBody", () => ({ __esModule: true, default: ({ content }: { content: string }) => <div>{content}</div> }));

const draft: TAlterSheetDraftResult = {
  kind: "sheet",
  place: "here",
  title: "학급비",
  ops: [
    { op: "set", at: "A1", rows: [["항목", "금액"], ["공책", 1200]], look: "table" },
    { op: "fill", range: "C2:C5", formula: "=B2*2" },
    { op: "sort", range: "A2:C5", by: [{ column: "B", desc: true }] },
  ],
  checks: ["연필 값이 비어 있음"],
  skipped: ["F2: 모르는 함수"],
  numbers: [{ at: "B2", numbers: [1200] }],
};

describe("SheetDraftCard", () => {
  test("할 일과 확인할 것을 보인다", () => {
    render(<SheetDraftCard draft={draft} applied={false} canApply onApply={jest.fn()} />);
    expect(screen.getAllByText("쓰기 A1:B2").length).toBeGreaterThan(0);
    expect(screen.getAllByText("=B2*2").length).toBeGreaterThan(0);
    expect(screen.getAllByText("B열 큰 것부터").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /전체 내용 보기$/ }));
    ["연필 값이 비어 있음", "빠짐: F2: 모르는 함수", "B2: 자료에 없는 수 1200"].forEach((words) => expect(screen.getByText(words)).toBeInTheDocument());
  });

  test("열린 시트가 있을 때만 넣을 수 있다", () => {
    const onApply = jest.fn();
    const { unmount } = render(<SheetDraftCard draft={draft} applied={false} canApply onApply={onApply} />);
    fireEvent.click(screen.getByRole("button", { name: "시트에 넣기" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    unmount();
    render(<SheetDraftCard draft={draft} applied={false} canApply={false} onApply={onApply} />);
    expect(screen.queryByRole("button", { name: "시트에 넣기" })).toBeNull();
  });
});

describe("putSourceDraft", () => {
  const pageWith = (applySheetDraft?: jest.Mock) => ({ pageType: "spreadsheet", applySheetDraft }) as unknown as TAlterPageContext;

  test("넣은 칸, 바뀐 칸, 셈이 안 되는 칸을 한 줄로 알린다", async () => {
    const undo = () => true;
    const put = jest.fn(async () => ({ count: 9, changed: 2, kept: 1, errors: ["F5 #DIV/0!"], undo }));
    expect(await putSourceDraft(pageWith(put), draft)).toEqual({
      count: 9, skipped: 1, undo, text: "9칸 넣었어요 · 있던 값 2칸 바뀜 · 합친 칸 때문에 빠진 것 있음 · 셈이 안 되는 칸: F5 #DIV/0!",
    });
    expect(await putSourceDraft(pageWith(jest.fn(async () => ({ count: 0, changed: 0, kept: 0, errors: [], undo }))), draft)).toMatchObject({ text: "시트에 넣었어요" });
  });

  test("시트 화면이 아니거나 아직 열리지 않았으면 까닭을 알린다", async () => {
    expect(await putSourceDraft(pageWith(), draft)).toEqual({ kind: "noPlaceHere" });
    expect(await putSourceDraft(pageWith(jest.fn(async () => null)), draft)).toEqual({ kind: "sheetNotPut" });
  });
});

test("시트 초안도 오면 바로 넣는다", () => {
  const page = { pageType: "spreadsheet", applySheetDraft: jest.fn() } as unknown as TAlterPageContext;
  const answer = { id: "a-1", role: "assistant", content: "", draft, createdAt: new Date(Date.now() + 1000).toISOString() } as ChatMessage;
  const put = jest.fn();
  const { result, rerender } = renderHook(({ messages }: { messages: ChatMessage[] }) => useSourceAutoPut(messages, page, put), { initialProps: { messages: [] as ChatMessage[] } });
  result.current();
  rerender({ messages: [answer] });
  expect(put).toHaveBeenCalledWith("a-1", draft);
});

test("새로 만든 시트는 열과 적힌 줄, 빈 줄의 수, 스타일 이름을 보인다", () => {
  const page = { name: "장부", title: "동아리 장부", sub: "", columns: [{ label: "날짜" }, { label: "금액" }], rows: [["12월 1일", 500], [null, "=B6"], [null, null]] };
  render(<SheetDraftCard draft={{ kind: "sheet", place: "here", fresh: true, title: "장부", dress: "ink", ops: [{ op: "rename", name: "장부" }, { op: "page", page }] }} applied={false} canApply onApply={jest.fn()} />);
  expect(screen.getAllByText("새 시트 동아리 장부").length).toBeGreaterThan(0);
  expect(screen.getAllByText("12월 1일 | 500").length).toBeGreaterThan(0);
  expect(screen.getAllByText("적을 빈 줄 2개").length).toBeGreaterThan(0);
  expect(screen.getByText(/먹/)).toBeInTheDocument();
  expect(screen.queryByText(/시트 이름/)).toBeNull();
});

test("스타일만 바꾸는 초안은 바꿀 스타일을 보인다", () => {
  render(<SheetDraftCard draft={{ kind: "sheet", place: "here", title: "장부", dress: "apricot", restyle: true, ops: [] }} applied={false} canApply onApply={jest.fn()} />);
  expect(screen.getAllByText("스타일 바꾸기").length).toBeGreaterThan(0);
  expect(screen.getAllByText("살구").length).toBeGreaterThan(0);
});
