/**
 * 탭의 주소 해시: 옛 모양(이름이 곧 키)은 전과 같고,
 * 새 모양(키와 이름 분리)은 예전 이름의 해시를 새 키로 넘긴다.
 */
import { act, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, RouterProvider, createMemoryRouter, useLocation } from "react-router-dom";
import Tab from "./Tab";
import useLeaveGuard, { leavesTab } from "hooks/useLeaveGuard";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentUser: { academyId: "a" } }),
}));
jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: "modern" }),
}));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "/a/s" }));

const boardItems = [
  { key: "activities", label: "Activities", element: <p>activity panel</p>, legacy: ["활동"] },
  { key: "docs", label: "Docs", element: <p>docs panel</p>, legacy: ["문서"] },
  { key: "chat", label: "Chat", element: <p>chat panel</p>, legacy: ["채팅"] },
];
const courseItems = { 계획서: <p>plan panel</p>, 평가: <p>grade panel</p> };

let root: Root;
let container: HTMLDivElement;

const setup = (entry: string | { pathname: string; search?: string; hash?: string; state?: unknown }, items: any, props: any = {}) => {
  const router = createMemoryRouter(
    [{ path: "*", element: <Tab items={items} {...props} /> }],
    { initialEntries: [entry] }
  );
  act(() => {
    root.render(<RouterProvider router={router} />);
  });
  return router;
};
const where = (router: any) =>
  `${router.state.location.pathname}${router.state.location.search}${decodeURIComponent(router.state.location.hash)}`;
const text = () => container.textContent || "";
const clickTab = (label: string) => {
  const el = Array.from(container.querySelectorAll("div")).find(
    (node) => node.childNodes.length > 0 && node.firstChild?.nodeType === 3 && node.firstChild.textContent === label
  ) as HTMLElement;
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("새 모양: 키와 이름을 나눈 탭", () => {
  test("이름은 화면에, 키는 주소에 쓴다", () => {
    const router = setup("/a/s/boards/b1#docs", boardItems);
    expect(text()).toContain("Activities");
    expect(text()).toContain("docs panel");
    expect(where(router)).toBe("/a/s/boards/b1#docs");
  });

  test("예전 이름의 해시는 새 키로 넘기고, 파라미터와 기록 표시는 그대로 둔다", () => {
    const router = setup(
      { pathname: "/a/s/boards/b1", search: "?sheet=f1&row=r1", hash: `#${encodeURIComponent("활동")}`, state: { fromActivityList: true } },
      boardItems
    );
    expect(where(router)).toBe("/a/s/boards/b1?sheet=f1&row=r1#activities");
    expect(router.state.location.state).toEqual({ fromActivityList: true });
    expect(text()).toContain("activity panel");
  });

  test("해시가 없으면 기본 탭(옛 이름으로 지정해도 됨)", () => {
    const router = setup("/a/s/boards/b1", boardItems, { defaultTab: "문서" });
    expect(where(router)).toBe("/a/s/boards/b1#docs");
    expect(text()).toContain("docs panel");
  });

  test("목록에 없는 탭의 주소는 빈 화면 대신 기본 탭을 보이고, 그 탭이 생기면 옮겨 간다(#2734)", () => {
    const onTabChange = jest.fn();
    const noChat = boardItems.filter((item) => item.key !== "chat");
    const Late = () => {
      const [items, setItems] = useState(noChat);
      return <><button onClick={() => setItems(boardItems)}>load</button><Tab items={items} defaultTab="docs" onTabChange={onTabChange} /></>;
    };
    const router = createMemoryRouter([{ path: "*", element: <Late /> }], { initialEntries: ["/a/s/boards/b1#chat"] });
    act(() => { root.render(<RouterProvider router={router} />); });
    expect(text()).toContain("docs panel");
    expect(where(router)).toBe("/a/s/boards/b1#chat");
    act(() => { container.querySelector("button")!.click(); });
    expect(text()).toContain("chat panel");
    expect(onTabChange).not.toHaveBeenCalled();
  });

  test("보드 채팅 딥링크는 해시가 없어도 채팅 탭", () => {
    const router = setup("/a/s/boards/b1?boardChatRoom=r1", boardItems, { defaultTab: "activities" });
    expect(where(router)).toBe("/a/s/boards/b1?boardChatRoom=r1#chat");
    expect(text()).toContain("chat panel");
  });

  test("탭을 누르면 키로 알리고 주소도 키로 바뀐다", () => {
    const onTabChange = jest.fn();
    const router = setup("/a/s/boards/b1#activities", boardItems, { onTabChange, badges: { chat: 3 } });
    expect(text()).toContain("3");
    clickTab("Docs");
    expect(onTabChange).toHaveBeenCalledWith("docs");
    expect(where(router)).toBe("/a/s/boards/b1#docs");
    expect(text()).toContain("docs panel");
  });
});

describe("옛 모양: 이름이 곧 키인 탭은 전과 같다", () => {
  test("한글 해시를 그대로 쓴다", () => {
    const router = setup(`/a/s/courses/c1#${encodeURIComponent("평가")}`, courseItems);
    expect(where(router)).toBe("/a/s/courses/c1#평가");
    expect(text()).toContain("grade panel");
  });

  test("해시가 없으면 첫 탭으로 간다", () => {
    const router = setup("/a/s/courses/c1", courseItems);
    expect(where(router)).toBe("/a/s/courses/c1#계획서");
    expect(text()).toContain("plan panel");
  });

  test("보드 채팅 딥링크는 「채팅」 탭", () => {
    const router = setup("/a/s/courses/c1?boardChatRoom=r1", { 계획서: <p>plan</p>, 채팅: <p>chat panel</p> });
    expect(where(router)).toBe("/a/s/courses/c1?boardChatRoom=r1#채팅");
    expect(text()).toContain("chat panel");
  });
});

const Guarded = () => {
  useLeaveGuard(() => true, true, undefined, leavesTab);
  return <p>activity panel</p>;
};

describe("떠날지 묻는 창에서 취소하면 탭이 그대로다(#2605)", () => {
  test("막힌 이동은 탭을 바꾸지 않는다", () => {
    const onTabChange = jest.fn();
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    const guardedItems = [{ ...boardItems[0], element: <Guarded /> }, ...boardItems.slice(1)];
    // 앱처럼 <MemoryRouter>(navigator를 감싸는 useLeaveGuard가 듣는 라우터)로 그린다
    let loc: any;
    const Where = () => { loc = useLocation(); return null; };
    act(() => {
      root.render(
        <MemoryRouter initialEntries={["/a/s/boards/b1#activities"]}>
          <Routes><Route path="*" element={<><Tab items={guardedItems} onTabChange={onTabChange} /><Where /></>} /></Routes>
        </MemoryRouter>
      );
    });
    clickTab("Docs");
    expect(confirm).toHaveBeenCalled();
    expect(`${loc.pathname}${loc.hash}`).toBe("/a/s/boards/b1#activities");
    expect(text()).toContain("activity panel");
    expect(onTabChange).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
});

describe("키보드와 화면 읽기", () => {
  const tabs = () => Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]'));
  const press = (key: string) => act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));

  test("켜진 탭만 Tab 키로 닿고, 화살표로 옮겨 Enter로 고른다", () => {
    const router = setup("/boards/1#activities", boardItems);
    expect(tabs().map((tab) => [tab.textContent, tab.getAttribute("aria-selected"), tab.tabIndex])).toEqual([
      ["Activities", "true", 0],
      ["Docs", "false", -1],
      ["Chat", "false", -1],
    ]);
    tabs()[0].focus();
    press("ArrowLeft");
    expect(document.activeElement).toBe(tabs()[2]);
    press("ArrowRight");
    press("ArrowRight");
    expect(text()).toContain("activity panel");
    press("Enter");
    expect(where(router)).toBe("/a/s/boards/1#docs");
    expect(text()).toContain("docs panel");
    const panel = container.querySelector('[role="tabpanel"]')!;
    expect(document.getElementById(panel.getAttribute("aria-labelledby")!)).toBe(tabs()[1]);
  });

  test("다시 그려도 탭은 같은 요소라 초점이 남는다", () => {
    let bump = () => {};
    const Screen = () => {
      const [n, setN] = useState(0);
      bump = () => setN(n + 1);
      return <Tab items={boardItems} badges={{ docs: n }} />;
    };
    const router = createMemoryRouter([{ path: "*", element: <Screen /> }], { initialEntries: ["/boards/1#activities"] });
    act(() => root.render(<RouterProvider router={router} />));
    const docs = tabs()[1];
    docs.focus();
    act(() => bump());
    expect(docs.textContent).toBe("Docs1");
    expect(document.activeElement).toBe(docs);
  });
});
