/**
 * 문서를 쓰거나 고치다 탭을 누르거나 뒤로 가면 묻고, 남기로 하면 글이 그대로다(#2583).
 * 앱처럼 <BrowserRouter>로 그려 진짜 브라우저 기록(jsdom)으로 확인한다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Tab from "components/tab/Tab";
import { courseBoardTabs } from "pages/courses/tab/courseBoardTabs";
import AltDocsView from "./AltDocsView";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let mockDesignStyle = "classic";
const mockPosts = [
  { _id: "p1", title: "첫 문서", content: "처음 글", author: "u1", revision: 1, createdAt: "2026-12-17" },
  { _id: "p2", title: "둘째 문서", content: "둘째 글", author: "u1", revision: 1, createdAt: "2026-12-17" },
];
const mockBoard = { _id: "b1", name: "보드", school: "s", creator: "u1", boardMode: "text" } as any;

jest.mock("contexts/authContext", () => {
  const auth = {
    currentUser: { _id: "u1", userId: "u1", academyId: "a", auth: "member" },
    currentSchool: { school: "s" },
  };
  return { useAuth: () => auth, useAuthMaybe: () => auth };
});
jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: mockDesignStyle }),
}));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "/a/s" }));
jest.mock("hooks/useRegisterAlterSnapshot", () => ({ __esModule: true, default: () => {} }));
jest.mock("hooks/useRegisterAlterDocument", () => ({ __esModule: true, default: () => {} }));
jest.mock("hooks/useAPIv2", () => {
  const api = {
    BoardAPI: { RBoard: () => Promise.resolve({ board: mockBoard }) },
    UserAPI: { RUsers: () => Promise.resolve({ users: [] }) },
    ChatAPI: {},
    AltFormAPI: { RAltForms: () => Promise.resolve({ forms: [] }) },
    PostAPI: {
      RPosts: () => Promise.resolve({ posts: mockPosts }),
      RPost: ({ params }: any) =>
        Promise.resolve({ post: mockPosts.find((p) => p._id === params._id) }),
      UPost: () => Promise.resolve({ post: { revision: 2 } }),
      CPost: () => Promise.resolve({ post: { _id: "p1" } }),
    },
  };
  return { __esModule: true, ALERT_ERROR: () => {}, default: () => api };
});
jest.mock("components/markdown", () => ({
  MarkdownEditor: ({ value, onChange, onUserEdit }: any) => (
    <textarea
      data-testid="body"
      value={value}
      onChange={(e) => {
        onUserEdit?.();
        onChange(e.target.value);
      }}
    />
  ),
}));
jest.mock("../postMode/PostSourcePane", () => ({ __esModule: true, default: () => <p>시트 칸</p> }));
jest.mock("components/markdown/EmbedDialog", () => ({ __esModule: true, default: () => null }));
jest.mock("../PostPid", () => ({
  __esModule: true,
  default: ({ postId, onEdit }: any) => (
    <div>
      읽는 문서 {postId}
      <button onClick={() => onEdit(postId)}>읽기에서 수정</button>
    </div>
  ),
}));
jest.mock("../views/PostBlogView", () => ({ __esModule: true, default: () => null }));
jest.mock("./DocTemplateDialogs", () => ({ __esModule: true, default: () => null }));
jest.mock("./DocCardActions", () => ({
  __esModule: true,
  default: ({ post, onEdit }: any) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onEdit();
      }}
    >
      연필 {post._id}
    </button>
  ),
}));
// 수업 화면이 끼우는 탭은 진짜 courseBoardTabs로 만들고, 보드 안쪽은 문서 탭만 그린다
jest.mock("./AltBoardView", () => {
  const Docs = jest.requireActual("./AltDocsView").default;
  return {
    __esModule: true,
    default: ({ board, surface }: any) =>
      surface === "docs" ? <Docs board={board} inCourse /> : <p>활동 화면</p>,
  };
});

const boardItems = [
  { key: "activities", label: "활동", element: <p>활동 화면</p> },
  { key: "docs", label: "문서", element: <AltDocsView board={mockBoard} /> },
];

let root: Root;
let container: HTMLDivElement;
let confirmLeave: jest.SpyInstance;

const settle = async () => {
  // act 안의 갱신은 act가 끝날 때 그려진다. 그때 부른 기록 이동(취소하면 되돌아가기)까지 기다리려고 두 번 돈다.
  for (let i = 0; i < 2; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
  }
};
const text = () => container.textContent || "";
const body = () => container.querySelector<HTMLTextAreaElement>('[data-testid="body"]');
const click = async (label: string) => {
  const isNamed = (n: HTMLElement) => (n.textContent || "").trim() === label || n.getAttribute("title") === label;
  const el = ["button", "div"].map((tag) => Array.from(container.querySelectorAll<HTMLElement>(tag)).find(isNamed)).find(Boolean);
  if (!el) throw new Error(`「${label}」이 없습니다: ${text()}`);
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await settle();
};
/** 펼친 메뉴는 body에 그려진다 */
const pickMenu = async (label: string) => {
  const item = Array.from(document.querySelectorAll<HTMLElement>("[role=menuitem]")).find((n) => n.textContent === label)!;
  act(() => item.click());
  await settle();
};
const write = (value: string) => {
  const el = body()!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const back = async () => {
  act(() => window.history.back());
  await settle();
};

const openDocsTab = async (items: any = boardItems, path = "/a/s/boards/b1") => {
  window.history.pushState(null, "", "/a/s/before");
  window.history.pushState(null, "", `${path}#docs`);
  act(() => {
    root.render(
      <BrowserRouter>
        <Routes>
          <Route path="/a/s/before" element={<p>이전 화면</p>} />
          <Route path="*" element={<Tab items={items} />} />
        </Routes>
      </BrowserRouter>
    );
  });
  await settle();
};

beforeEach(() => {
  mockDesignStyle = "classic";
  (globalThis as any).ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  confirmLeave = jest.spyOn(window, "confirm").mockReturnValue(false);
  jest.spyOn(window, "alert").mockImplementation(() => {});
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

describe.each([
  ["보드 화면", () => boardItems, "/a/s/boards/b1"],
  ["수업에 끼운 보드 탭", () => courseBoardTabs(mockBoard, false), "/a/s/courses/enrolled/c1"],
])("%s: 연필로 연 문서", (_name, items, path) => {
  test("고치다 다른 탭을 누르면 묻고, 취소하면 글이 남는다", async () => {
    await openDocsTab(items(), path);
    await click("연필 p1");
    write("고친 글");
    await click("활동");
    expect(confirmLeave).toHaveBeenCalledTimes(1);
    expect(body()?.value).toBe("고친 글");

    confirmLeave.mockReturnValue(true);
    await click("활동");
    expect(text()).toContain("활동 화면");
  });

  test("고치다 뒤로 가면 묻고, 취소하면 몇 번이든 글이 남는다", async () => {
    await openDocsTab(items(), path);
    await click("연필 p1");
    write("고친 글");
    await back();
    expect(confirmLeave).toHaveBeenCalledTimes(1);
    expect(body()?.value).toBe("고친 글");
    await back();
    expect(confirmLeave).toHaveBeenCalledTimes(2);
    expect(body()?.value).toBe("고친 글");

    confirmLeave.mockReturnValue(true);
    await back();
    expect(confirmLeave).toHaveBeenCalledTimes(3);
    expect(body()).toBeNull();
    expect(text()).toContain("연필 p1");
    await back();
    expect(text()).toContain("이전 화면");
    expect(confirmLeave).toHaveBeenCalledTimes(3);
  });
});

test("고친 것이 없으면 탭도 뒤로 가기도 묻지 않는다", async () => {
  await openDocsTab();
  await click("연필 p1");
  await back();
  expect(text()).toContain("연필 p1");
  await click("연필 p1");
  await click("활동");
  expect(text()).toContain("활동 화면");
  expect(confirmLeave).not.toHaveBeenCalled();
});

test("저장한 뒤에는 묻지 않는다", async () => {
  await openDocsTab();
  await click("연필 p1");
  write("고친 글");
  await click("저장");
  expect(text()).toContain("에 저장함");
  await back();
  expect(body()).toBeNull();
  expect(confirmLeave).not.toHaveBeenCalled();
});

test("새 문서를 쓰다 뒤로 가도 묻고, 저장해 편집으로 넘어간 뒤에는 묻지 않고 목록으로 간다", async () => {
  await openDocsTab();
  await click("새 문서");
  await pickMenu("문서");
  write("새 글");
  await back();
  expect(confirmLeave).toHaveBeenCalledTimes(1);
  expect(body()?.value).toBe("새 글");

  const title = container.querySelector<HTMLInputElement>("input:not([type=file])")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "제목");
    title.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("저장");
  expect(body()?.value).toBe("새 글"); // 쓰던 화면 그대로 만든 문서(p1)를 이어 고친다
  expect(text()).toContain("에 저장함");
  await back();
  expect(text()).toContain("연필 p1");
  expect(confirmLeave).toHaveBeenCalledTimes(1);
});

test("엑셀 파일을 문서 목록에 놓으면 시트로 연다", async () => {
  await openDocsTab();
  const file = Object.assign(new File(["x"], "예산.xlsx"), { arrayBuffer: async () => new ArrayBuffer(1) });
  const drag = async (name: string) => {
    const event = new Event(name, { bubbles: true, cancelable: true });
    Object.assign(event, { dataTransfer: { types: ["Files"], files: [file] } });
    act(() => void Array.from(container.querySelectorAll("button")).find((n) => n.textContent === "연필 p1")!.dispatchEvent(event));
    await settle();
  };
  await drag("dragenter");
  expect(text()).toContain("놓으면 열기");
  await drag("dragleave");
  expect(text()).not.toContain("놓으면 열기");
  await drag("dragenter");
  await drag("drop");
  expect(text()).not.toContain("놓으면 열기");
  expect(text()).toContain("시트 칸");
  expect(container.querySelector<HTMLInputElement>("input:not([type=file])")!.value).toBe("예산");
});

test("읽는 화면의 「수정」으로 열어도 묻고, 나가면 문서 목록으로 간다", async () => {
  await openDocsTab();
  await click("첫 문서");
  await click("읽기에서 수정");
  write("고친 글");
  await back();
  expect(confirmLeave).toHaveBeenCalledTimes(1);
  expect(body()?.value).toBe("고친 글");
  confirmLeave.mockReturnValue(true);
  await back();
  expect(text()).toContain("연필 p1");
});

test("새 디자인의 옆 목록: 고친 것이 있을 때만 묻는다", async () => {
  mockDesignStyle = "modern";
  window.innerWidth = 1440;
  const pick = async (title: string) => {
    const el = Array.from(container.querySelectorAll<HTMLElement>("button")).find((n) =>
      (n.textContent || "").includes(title)
    )!;
    act(() => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
  };
  await openDocsTab();
  await pick("첫 문서");
  await click("읽기에서 수정");
  await pick("둘째 문서");
  expect(confirmLeave).not.toHaveBeenCalled();
  expect(text()).toContain("읽는 문서 p2");

  await click("읽기에서 수정");
  write("고친 글");
  await pick("첫 문서");
  expect(confirmLeave).toHaveBeenCalledTimes(1);
  expect(body()?.value).toBe("고친 글");
});

test("쓰는 중에 창 너비가 목록 칸의 경계를 넘나들어도 쓰던 글이 남는다(#2518)", async () => {
  mockDesignStyle = "modern";
  const resize = async (width: number) => {
    window.innerWidth = width;
    act(() => void window.dispatchEvent(new Event("resize")));
    await settle();
  };
  await resize(500);
  await openDocsTab();
  await click("연필 p1");
  write("고친 글");
  const written = body();
  await resize(1440);
  expect(body()).toBe(written);
  expect(body()?.value).toBe("고친 글");
  await resize(500);
  expect(body()).toBe(written);
  expect(body()?.value).toBe("고친 글");
});
