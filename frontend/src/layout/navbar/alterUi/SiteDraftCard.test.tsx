import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { TAlterPageContext } from "contexts/alterContext";
import type { ChatMessage } from "./chatMessage";
import SiteDraftCard from "./SiteDraftCard";
import { putSourceDraft } from "./sourceDraft";
import type { TAlterSiteDraftResult } from "./types";
import useSitePrep from "./useSitePrep";
import useSourceAutoPut from "./useSourceAutoPut";

// 마크다운 보기는 ESM 묶음을 쓴다. 이 시험은 카드의 줄과 단추만 보므로 글 그대로 그린다.
jest.mock("./DraftRichBody", () => ({ __esModule: true, default: ({ content }: { content: string }) => <div>{content}</div> }));

const draft: TAlterSiteDraftResult = {
  kind: "site", title: "축제", look: "", checks: ["날짜"], skipped: ["remove: 없는 번호"], numbers: ["120"],
  ops: [{ op: "text", n: 2, from: "강당", to: "운동장" }, { op: "insert", after: 1, block: { kind: "quote", text: "즐거웠어요", by: "1학년" } }],
};
const pageWith = (applySiteDraft?: jest.Mock) => ({ pageType: "site", applySiteDraft, getSiteView: () => ({ view: null, foreign: true }) }) as unknown as TAlterPageContext;

test("할 일과 확인할 것을 보이고, 열린 홈페이지가 있을 때만 넣는다", () => {
  const onApply = jest.fn();
  const { unmount } = render(<SiteDraftCard draft={draft} applied={false} canApply onApply={onApply} />);
  expect(screen.getAllByText("강당 → 운동장").length).toBeGreaterThan(0);
  expect(screen.getByText("확인할 것 3")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "홈페이지에 넣기" }));
  expect(onApply).toHaveBeenCalledTimes(1);
  unmount();
  render(<SiteDraftCard draft={draft} applied={false} canApply={false} onApply={onApply} />);
  expect(screen.queryByRole("button", { name: "홈페이지에 넣기" })).toBeNull();
});

test("찾아 넣은 그림의 수와 출처를 보이고, 찾은 낱말과 번호는 글로 보이지 않는다", () => {
  const site: TAlterSiteDraftResult["site"] = { name: "숲", menu: [], foot: "", blocks: [{ kind: "gallery", kicker: "", title: "손으로", items: [{ title: "숟가락 깎기", text: "30분", find: "나무 숟가락", picture: "77123" }] }] };
  const { container } = render(<SiteDraftCard draft={{ kind: "site", title: "숲", look: "forest", site, pictures: [{ id: "77123", by: "kim", page: null }] }} applied={false} canApply onApply={jest.fn()} />);
  expect(container).toHaveTextContent("그림 1장 Pixabay");
  expect(container).toHaveTextContent("숟가락 깎기");
  expect(container).not.toHaveTextContent("나무 숟가락");
  expect(container).not.toHaveTextContent("77123");
});

test("넣은 결과를 알리고, 넣지 못했으면 까닭을 알린다", async () => {
  expect(await putSourceDraft(pageWith(jest.fn(async () => ({ count: 1, missed: 1, undo: () => true }))), draft)).toMatchObject({ text: "홈페이지에 넣었어요 · 하지 못한 것 1가지" });
  expect(await putSourceDraft(pageWith(jest.fn(async () => null)), draft)).toMatchObject({ kind: "siteNotPut" });
  expect(await putSourceDraft(pageWith(), draft)).toMatchObject({ kind: "noPlaceHere" });
});

test("보낸 뒤에 온 초안은 열린 홈페이지에 바로 들어간다", () => {
  const put = jest.fn();
  const page = pageWith(jest.fn());
  const { result, rerender } = renderHook(({ messages }) => useSourceAutoPut(messages, page, put), { initialProps: { messages: [] as ChatMessage[] } });
  result.current();
  rerender({ messages: [{ id: "m1", role: "assistant", content: "", draft, createdAt: new Date(Date.now() + 1000).toISOString() }] as ChatMessage[] });
  expect(put).toHaveBeenCalledWith("m1", draft);
});

test("고른 스타일을 싣고, 이어 고칠 때는 처음 고른 것에 묶지 않는다", () => {
  const { result } = renderHook(() => useSitePrep());
  act(() => result.current.look.setChoice("chalk"));
  expect(result.current.context(pageWith(jest.fn()))).toMatchObject({ siteOpen: true, siteLook: "chalk", siteView: null, siteForeign: true });
  expect(result.current.parts).toEqual(["칠판"]);
  const sent = result.current;
  act(() => sent.look.leaveIt());
  expect(result.current.context(null)).toMatchObject({ siteOpen: false, siteLook: "auto" });
  expect(result.current.parts).toEqual(["알아서"]);
});
