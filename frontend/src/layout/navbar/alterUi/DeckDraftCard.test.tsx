import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { TAlterPageContext } from "contexts/alterContext";
import type { ChatMessage } from "./chatMessage";
import DeckDraftCard from "./DeckDraftCard";
import type { TAlterDeckDraftResult } from "./types";
import useSourceAutoPut from "./useSourceAutoPut";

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

describe("DeckDraftCard", () => {
  const show = (props = {}) => render(<DeckDraftCard draft={draft} applied={false} canApply onApply={jest.fn()} {...props} />);

  test("쪽마다의 글과 확인할 것을 보인다", () => {
    show();
    // 카드와 크게 보기에 함께 그려진다
    expect(screen.getAllByText("2. 필요한 것").length).toBeGreaterThan(0);
    expect(screen.getAllByText("빛: 해에서 온다").length).toBeGreaterThan(0);
    expect(screen.getByText(/확인할 것: .*2쪽 글이 많음.*필요한 것: 자료에 없는 수 37/)).toBeInTheDocument();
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
