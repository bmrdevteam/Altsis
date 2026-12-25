/**
 * 문서 탭에서 문서를 읽다가 뒤로 가기를 누르면 보드 밖이 아니라 문서 목록으로 돌아온다(#2575).
 */
import { act, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { TDocsScreen, docsPostOf, useDocsViewHistory } from "./useDocsViewHistory";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const onBackToList = jest.fn();
const confirmLeave = jest.fn();

const Harness = () => {
  const [panel, setPanel] = useState<TDocsScreen>({ kind: "list" });
  const { open, closeToList } = useDocsViewHistory({
    screen: panel,
    show: setPanel,
    confirmLeave,
    onBackToList,
  });
  return (
    <div>
      <p data-testid="panel">{panel.kind === "list" ? "list" : `${panel.kind}:${panel.postId ?? ""}`}</p>
      <button onClick={() => open({ kind: "view", postId: "a" })}>open a</button>
      <button onClick={() => open({ kind: "view", postId: "b" })}>open b</button>
      <button onClick={closeToList}>close</button>
      <button onClick={() => open({ kind: "compose" })}>compose</button>
      <button onClick={() => open({ kind: "compose", postId: "a" })}>edit a</button>
    </div>
  );
};

let root: Root;
let container: HTMLDivElement;
const BOARD = "/a/s/boards/b1?mKind=pdf#docs";

const setup = (entries: any[] = ["/a/s/boards", BOARD]) => {
  const router = createMemoryRouter(
    [
      { path: "/a/s/boards/:id", element: <Harness /> },
      { path: "/a/s/boards", element: <div>board list page</div> },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 }
  );
  act(() => {
    root.render(<RouterProvider router={router} />);
  });
  return router;
};
const panel = () => container.querySelector('[data-testid="panel"]')?.textContent;
const click = (label: string) => {
  const el = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === label)!;
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};
const back = async (router: any) => {
  await act(async () => {
    await router.navigate(-1);
  });
};
const where = (router: any) =>
  `${router.state.location.pathname}${router.state.location.search}${router.state.location.hash}`;

beforeEach(() => {
  onBackToList.mockClear();
  confirmLeave.mockReset().mockReturnValue(true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("문서 탭의 뒤로 가기", () => {
  test("문서를 읽다가 뒤로 가면 보드 밖이 아니라 문서 목록으로 돌아온다", async () => {
    const router = setup();
    click("open a");
    expect(panel()).toBe("view:a");
    expect(where(router)).toBe(BOARD);
    expect(docsPostOf(router.state.location.state)).toBe("a");

    await back(router);
    expect(panel()).toBe("list");
    expect(where(router)).toBe(BOARD);
    expect(onBackToList).toHaveBeenCalledTimes(1);

    await back(router);
    expect(container.textContent).toContain("board list page");
  });

  test("문서를 보다 다른 문서를 열어도 기록은 한 칸만 쌓인다", async () => {
    const router = setup();
    click("open a");
    click("open b");
    expect(panel()).toBe("view:b");
    await back(router);
    expect(panel()).toBe("list");
    expect(where(router)).toBe(BOARD);
  });

  test("화면의 목록 단추로 닫으면 쌓은 칸을 되돌린다", async () => {
    const router = setup();
    click("open a");
    await act(async () => {
      click("close");
      await Promise.resolve();
    });
    expect(panel()).toBe("list");
    expect(docsPostOf(router.state.location.state)).toBeNull();
    expect(onBackToList).not.toHaveBeenCalled();
    await back(router);
    expect(container.textContent).toContain("board list page");
  });

  test("기록에 있던 다른 표시는 그대로 둔다", () => {
    const router = setup([{ pathname: "/a/s/boards/b1", hash: "#docs", state: { fromActivityList: true } }]);
    click("open a");
    expect(router.state.location.state).toEqual({ fromActivityList: true, docsPost: "a" });
  });

  test("새로 고침·앞으로 가기로 기록에 문서가 있으면 그 문서를 연다", () => {
    setup([{ pathname: "/a/s/boards/b1", hash: "#docs", state: { docsPost: "a" } }]);
    expect(panel()).toBe("view:a");
  });

  test("쓰다가 뒤로 가면 묻고, 남기로 하면 쓰던 화면과 기록이 그대로다(#2583)", async () => {
    confirmLeave.mockReturnValue(false);
    const router = setup();
    click("compose");
    await back(router);
    await back(router);
    expect(confirmLeave).toHaveBeenCalledTimes(2);
    expect(panel()).toBe("compose:");
    expect(where(router)).toBe(BOARD);
  });

  test("읽다가 고치기로 넘어가도 기록은 한 칸이라, 나가기로 하면 목록으로 온다", async () => {
    const router = setup();
    click("open a");
    click("edit a");
    expect(docsPostOf(router.state.location.state)).toBeNull();
    await back(router);
    expect(panel()).toBe("list");
    expect(onBackToList).toHaveBeenCalledTimes(1);
    await back(router);
    expect(container.textContent).toContain("board list page");
  });

  test("고치기를 마치고 읽기로 가거나 목록으로 닫을 때는 묻지 않는다", async () => {
    const router = setup();
    click("edit a");
    click("open a");
    expect(panel()).toBe("view:a");
    click("edit a");
    await act(async () => {
      click("close");
      await Promise.resolve();
    });
    expect(panel()).toBe("list");
    expect(confirmLeave).not.toHaveBeenCalled();
    await back(router);
    expect(container.textContent).toContain("board list page");
  });

  test("앞으로 가기로 기록에 쓰던 문서가 다시 나타나면 그 편집 화면을 연다", () => {
    setup([{ pathname: "/a/s/boards/b1", hash: "#docs", state: { docsCompose: "a" } }]);
    expect(panel()).toBe("compose:a");
  });
});
