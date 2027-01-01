/**
 * 실제 양식 화면(AltFormRenderer)과 탭(Tab)을 그대로 띄워
 * 제목 옆 < 단추와 뒤로 가기가 활동 목록으로 돌아가는지 확인한다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { todosChanged } from "pages/boards/schoolTodosCache";
import AltBoardView from "./AltBoardView";

jest.mock("socket.io-client", () => ({
  io: () => ({ on: jest.fn(), emit: jest.fn(), disconnect: jest.fn() }),
}));

jest.mock("contexts/authContext", () => ({
  useAuthMaybe: () => null,
  useAuth: () => ({
    currentUser: { _id: "u1", academyId: "a", auth: "member", userName: "나" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "student" },
  }),
}));

jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: "modern", theme: "light" }),
}));

jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "/a/s" }));
// 화면 문맥 등록은 AlterProvider가 필요하다. 뒤로 가기 시험과 무관해 비운다.
jest.mock("hooks/useRegisterAlterSnapshot", () => ({
  __esModule: true,
  default: () => undefined,
}));

const mockSubmitted = { _id: "r1", form: "form1", data: { f1: "낸 글" }, _submittedAt: "2026-12-30T00:00:00.000Z" };
let mockMyRows: any[] = [];
/** 활동 목록이 주는 양식 가운데 시험마다 다른 값 */
let mockFormState: any = {};

jest.mock("hooks/useAPIv2", () => {
  const form = {
    _id: "form1",
    title: "별무리학교 결재 시스템",
    description: "별무리학교 결재 시스템",
    board: "b1",
    fields: [{ _id: "f1", type: "text", label: "제목" }],
    settings: { allowResubmit: true, showOwnResponse: true },
    status: "open",
    isPublished: true,
  };
  const known: Record<string, any> = {
    // 활동에 안 보이는 앱 양식이 있는 보드 (실제 전자문서시스템 보드와 같은 조건)
    RAltForms: () => ({ forms: [{ ...form, ...mockFormState }, { ...form, _id: "app1", kind: "app" }] }),
    RAltForm: { form },
    RAltSheetRowMy: () => ({ rows: mockMyRows }),
    CAltSheetRow: () => ({ row: mockSubmitted }),
    RPostUnreadCount: { count: 0 },
    RAltSheetRowPendingApprovals: { rows: [], count: 0 },
    RBoardChatRooms: { rooms: [] },
  };
  const domain = () =>
    new Proxy(
      {},
      {
        get: (_t, name: string) => () =>
          // 목록 응답은 늦게 도착시켜, 뒤로 간 다음에 처리되게 한다
          new Promise((resolve) =>
            setTimeout(
              () => {
                const value = known[name] ?? { rows: [], forms: [], count: 0 };
                resolve(typeof value === "function" ? value() : value);
              },
              name === "RAltForms" ? 30 : 0
            )
          ),
      }
    );
  const api = new Proxy({}, { get: () => domain() });
  return { __esModule: true, default: () => api };
});

jest.mock("./AltFormList", () => ({
  __esModule: true,
  default: ({ onRespondForm }: any) => (
    <div>
      <div>활동 목록</div>
      <button onClick={() => onRespondForm("form1")}>양식 열기</button>
    </div>
  ),
}));
jest.mock("hooks/useRegisterAlterFormResponse", () => ({
  __esModule: true,
  default: () => undefined,
  useRegisterAlterFormResponse: () => undefined,
}));
jest.mock("components/markdown", () => ({
  __esModule: true,
  default: () => null,
  MarkdownEditor: () => null,
  MarkdownViewer: () => null,
  MarkdownWysiwygView: () => null,
  DocumentView: () => null,
}));
jest.mock("./AltFormBuilder", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("./AltDocsView", () => ({ __esModule: true, default: () => null }));
jest.mock("./BoardChatContainer", () => ({
  __esModule: true,
  default: () => null,
}));

const board: any = {
  _id: "b1",
  name: "전자문서시스템",
  school: "s",
  members: [{ user: "u1", role: "reader" }],
  chatEnabled: false,
};

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  mockMyRows = [];
  mockFormState = {};
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const has = (t: string) => (container.textContent || "").includes(t);
async function flush() {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
}
function clickSel(sel: string) {
  const el = container.querySelector(sel) as HTMLElement | null;
  if (!el) throw new Error(`not found: ${sel}`);
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}
function clickText(text: string) {
  const el = Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === text
  );
  if (!el) throw new Error(`button not found: ${text}`);
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function clickTab(label: string) {
  const el = Array.from(container.querySelectorAll("div")).find(
    (node) => node.children.length === 0 && node.textContent === label
  );
  if (!el) throw new Error(`tab not found: ${label}`);
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function setup(entries: string[]) {
  const router = createMemoryRouter(
    [
      { path: "/a/s/boards/:id", element: <AltBoardView board={board} /> },
      { path: "/a/s/boards", element: <div>보드 목록 페이지</div> },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 }
  );
  act(() => {
    root.render(<RouterProvider router={router} />);
  });
  return router;
}

const where = (r: any) =>
  `${r.state.location.pathname}${r.state.location.search}${r.state.location.hash}`;

describe("실제 양식 화면에서 뒤로 가기", () => {
  it("목록에서 연 양식: 제목 옆 < 단추", async () => {
    const router = setup(["/a/s/boards", "/a/s/boards/b1"]);
    await flush();
    clickText("양식 열기");
    await flush();
    expect(has("별무리학교 결재 시스템")).toBe(true);

    clickSel('button[aria-label="활동 목록으로"]');
    await flush();
    expect(where(router)).toBe("/a/s/boards/b1#activities");
    expect(has("활동 목록")).toBe(true);
  });

  it("할 일에서 바로 연 양식: 제목 옆 < 단추", async () => {
    const router = setup([
      "/a/s/boards",
      "/a/s/boards/b1?form=form1&mode=respond#활동",
    ]);
    await flush();
    expect(has("별무리학교 결재 시스템")).toBe(true);

    clickSel('button[aria-label="활동 목록으로"]');
    await flush();
    expect(where(router)).toBe("/a/s/boards/b1#activities");
    expect(has("활동 목록")).toBe(true);
  });

  it("목록에서 연 양식: 휴대폰 뒤로 단추", async () => {
    const router = setup(["/a/s/boards", "/a/s/boards/b1"]);
    await flush();
    clickText("양식 열기");
    await flush();
    await act(async () => {
      await router.navigate(-1);
    });
    await flush();
    expect(where(router)).toBe("/a/s/boards/b1#activities");
    expect(has("활동 목록")).toBe(true);
  });

  // #2574: 주소의 form·sheet를 지울 때 해시까지 지워져, 누른 탭 대신 활동 목록으로 돌아갔다.
  it("양식을 연 채 문서 탭을 누르면 문서 탭이 열리고 form만 지워진다", async () => {
    const router = setup(["/a/s/boards", "/a/s/boards/b1"]);
    await flush();
    clickText("양식 열기");
    await flush();
    expect(where(router)).toContain("form=form1");

    clickTab("문서");
    await flush();
    expect(where(router)).toBe("/a/s/boards/b1#docs");
    expect(has("활동 목록")).toBe(false);
  });

  it("옛 주소로 바로 연 양식에서 문서 탭을 눌러도 문서 탭이 열린다", async () => {
    const router = setup([
      "/a/s/boards",
      `/a/s/boards/b1?form=form1&mode=respond#${encodeURIComponent("활동")}`,
    ]);
    await flush();
    expect(has("별무리학교 결재 시스템")).toBe(true);
    clickTab("문서");
    await flush();
    expect(where(router)).toBe("/a/s/boards/b1#docs");
  });
});

// 한 번만 내는 활동은 더 쓸 것이 없어 낸 응답만 보인다. 그 화면에서도 목록으로 나갈 수 있어야 한다.
describe("한 번만 내는 활동을 낸 뒤", () => {
  const openSubmitted = async () => {
    const router = setup(["/a/s/boards", "/a/s/boards/b1"]);
    await flush();
    clickText("양식 열기");
    await flush();
    mockMyRows = [mockSubmitted];
    clickText("제출");
    await flush();
    expect(where(router)).toContain("mode=responses");
    return router;
  };
  const expectList = (router: any) => {
    expect(where(router)).toBe("/a/s/boards/b1#activities");
    expect(has("활동 목록")).toBe(true);
  };

  it("「활동 목록으로」를 누르면 목록이다", async () => {
    const router = await openSubmitted();
    clickSel('button[aria-label="활동 목록으로"]');
    await flush();
    expectList(router);
  });

  it("뒤로 가면 목록이다", async () => {
    const router = await openSubmitted();
    await act(async () => {
      await router.navigate(-1);
    });
    await flush();
    expectList(router);
  });

  it("「활동」 탭을 누르면 목록이다", async () => {
    const router = await openSubmitted();
    clickTab("활동");
    await flush();
    expectList(router);
  });

  it("이미 낸 활동을 쓰는 주소로 열었다가 나와도 목록이다", async () => {
    mockMyRows = [mockSubmitted];
    const router = setup(["/a/s/boards", "/a/s/boards/b1?form=form1&mode=respond#activities"]);
    await flush();
    expect(where(router)).toContain("mode=responses");
    clickSel('button[aria-label="활동 목록으로"]');
    await flush();
    expectList(router);
  });
});

it("응답을 내면 화면을 옮기지 않아도 「활동」 탭의 미제출 수가 줄어든다", async () => {
  mockFormState = { settings: { requiredMode: true }, myResponseCount: 0 };
  setup(["/a/s/boards", "/a/s/boards/b1?form=form1&mode=respond#activities"]);
  await flush();
  const badge = () => container.querySelector(".tab_badge")?.textContent;
  expect(badge()).toBe("1");
  mockFormState = { settings: { requiredMode: true }, myResponseCount: 1 };
  act(() => todosChanged()); // useAPIv2가 응답을 저장한 뒤 부르는 신호
  await flush();
  expect(badge()).toBeUndefined();
});
