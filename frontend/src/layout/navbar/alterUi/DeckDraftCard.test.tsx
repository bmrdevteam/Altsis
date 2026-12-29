import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { TAlterPageContext } from "contexts/alterContext";
import type { ChatMessage } from "./chatMessage";
import DeckDraftCard from "./DeckDraftCard";
import { putSourceDraft } from "./sourceDraft";
import type { TAlterDeckDraftResult } from "./types";
import useSourceAutoPut from "./useSourceAutoPut";

// 마크다운 보기는 ESM 묶음을 쓴다. 이 시험은 카드의 줄과 단추만 보므로 글 그대로 그린다.
jest.mock("./DraftRichBody", () => ({ __esModule: true, default: ({ content }: { content: string }) => <div>{content}</div> }));

const draft: TAlterDeckDraftResult = {
  kind: "deck",
  mode: "layout",
  title: "광합성",
  look: { bg: "#ffffff", ink: "#111111", deep: "#173f2e", on: "#ffffff", soft: "#eeeeee", accent: "#f0b429" },
  pages: [
    { layout: "cover", title: "광합성", sub: "잎이 하는 일" },
    { layout: "list", title: "필요한 것", items: [{ h: "빛", t: "해에서 온다" }, { h: "물" }] },
  ],
  checks: ["2쪽 글이 많음"],
  numbers: [{ title: "필요한 것", numbers: ["37"] }],
  pictures: [{ id: "1", by: "a", page: null }],
};

/** 카드를 눌러 내용을 연다. 확인할 것은 연 내용의 맨 위에 모여 있다. */
const openView = () => fireEvent.click(screen.getByRole("button", { name: /전체 내용 보기$/ }));

describe("DeckDraftCard", () => {
  const show = (props = {}) => render(<DeckDraftCard draft={draft} applied={false} canApply onApply={jest.fn()} {...props} />);

  test("쪽마다의 글과 확인할 것을 보인다", () => {
    show();
    expect(screen.getAllByText("2. 필요한 것").length).toBeGreaterThan(0);
    expect(screen.getAllByText("빛: 해에서 온다").length).toBeGreaterThan(0);
    expect(screen.getByText(/확인할 것 \d/)).toBeInTheDocument();
    openView();
    ["2쪽 글이 많음", "필요한 것: 자료에 없는 수 37"].forEach((words) => expect(screen.getByText(words)).toBeInTheDocument());
  });

  test("열린 발표가 있을 때만 넣을 수 있다", () => {
    const onApply = jest.fn();
    const { unmount } = show({ onApply });
    fireEvent.click(screen.getByRole("button", { name: "발표에 넣기" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    unmount();
    show({ canApply: false });
    expect(screen.queryByRole("button", { name: "발표에 넣기" })).toBeNull();
  });
});

describe("고치는 초안", () => {
  const edits: TAlterDeckDraftResult = {
    ...draft,
    pages: [draft.pages[1]],
    checks: [],
    pictures: [],
    skipped: ["9쪽은 없습니다."],
    numbers: [{ page: 3, numbers: ["37"] }],
    edits: {
      key: "k",
      ops: [
        { op: "text", n: 3, lines: ["**빛** 해에서 와요"] },
        { op: "insert", n: 0, pages: [0] },
        { op: "move", n: 5, to: 2 },
      ],
    },
  };

  test("쪽 대신 할 일을 쪽 번호와 함께 보인다", () => {
    render(<DeckDraftCard draft={edits} applied={false} canApply onApply={jest.fn()} />);
    ["3쪽 글", "빛 해에서 와요", "맨 앞 새 쪽", "빛: 해에서 온다", "5쪽 옮기기", "2쪽 뒤"].forEach((words) => expect(screen.getAllByText(words).length).toBeGreaterThan(0));
    openView();
    ["빠짐: 9쪽은 없습니다.", "3쪽: 자료에 없는 수 37"].forEach((words) => expect(screen.getByText(words)).toBeInTheDocument());
  });

  test("한 일과 하지 못한 일, 글이 넘친 쪽을 한 줄로 알린다. 다시 연 발표면 고치지 않는다", async () => {
    const undo = () => true;
    const page = (placed: unknown) => ({ applyDeckDraft: async () => placed } as unknown as TAlterPageContext);
    await expect(putSourceDraft(page({ count: 1, plain: 0, changed: 3, skipped: 1, tight: [2, 4], undo }), edits)).resolves.toMatchObject({
      text: "3곳 고쳤어요 · 못 고친 곳 1 · 글이 넘치는 쪽: 2, 4",
      undo,
    });
    await expect(putSourceDraft(page({ count: 2, plain: 0, undo }), draft)).resolves.toMatchObject({ text: "2쪽 넣었어요" });
    await expect(putSourceDraft(page(null), edits)).resolves.toMatchObject({ kind: "deckNotEdited" });
  });
});

describe("useSourceAutoPut", () => {
  const target = jest.fn();
  const page = { pageType: "deck", applyDeckDraft: target } as unknown as TAlterPageContext;
  const answer = { id: "a-1", role: "assistant", content: "", draft, createdAt: new Date(Date.now() + 1000).toISOString() } as ChatMessage;
  const start = (first: ChatMessage[] = []) => {
    const put = jest.fn();
    const hook = renderHook(({ messages, at }: { messages: ChatMessage[]; at: TAlterPageContext | null }) => useSourceAutoPut(messages, at, put), {
      initialProps: { messages: first, at: page as TAlterPageContext | null },
    });
    return { put, ...hook };
  };

  test("보낸 뒤에 온 초안을 한 번 넣는다", () => {
    const { put, result, rerender } = start();
    result.current();
    rerender({ messages: [answer], at: page });
    rerender({ messages: [{ ...answer }], at: page });
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith("a-1", draft);
  });

  test("그사이 다른 발표를 열었거나 옛 초안이면 넣지 않는다", () => {
    const moved = start();
    moved.result.current();
    moved.rerender({ messages: [answer], at: { ...page, applyDeckDraft: jest.fn() } });
    expect(moved.put).not.toHaveBeenCalled();

    const old = start();
    old.result.current();
    old.rerender({ messages: [{ ...answer, createdAt: "2026-01-01T00:00:00.000Z" }], at: page });
    expect(old.put).not.toHaveBeenCalled();
  });
});
