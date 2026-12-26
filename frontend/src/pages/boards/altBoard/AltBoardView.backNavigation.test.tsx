/**
 * 활동 탭 상세 화면에서 휴대폰·브라우저 뒤로 단추를 눌렀을 때
 * 활동 목록으로 돌아오는지 확인한다.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltBoardView from "./AltBoardView";

const FORM = { _id: "form1", title: "결재", fields: [] };

jest.mock("socket.io-client", () => ({
  io: () => ({ on: jest.fn(), emit: jest.fn(), disconnect: jest.fn() }),
}));

jest.mock("contexts/authContext", () => ({
  useAuthMaybe: () => null,
  useAuth: () => ({
    currentUser: { _id: "u1", academyId: "a", auth: "member" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "student" },
  }),
}));

jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: "modern" }),
}));

jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "/a/s" }));
// 화면 문맥 등록은 AlterProvider가 필요하다. 뒤로 가기 시험과 무관해 비운다.
jest.mock("hooks/useRegisterAlterSnapshot", () => ({
  __esModule: true,
  default: () => undefined,
}));

jest.mock("hooks/useAPIv2", () => {
  const ok = (v: any) => () => Promise.resolve(v);
  const api = {
    AltFormAPI: {
      RAltForms: ok({ forms: [{ _id: "form1", title: "결재", fields: [] }] }),
    },
    PostAPI: { RPostUnreadCount: ok({ count: 0 }) },
    AltSheetRowAPI: {
      RAltSheetRowPendingApprovals: ok({ rows: [], count: 0 }),
    },
    BoardChatAPI: {
      RBoardChatRooms: ok({ rooms: [] }),
      UBoardChatRead: ok({}),
    },
  };
  return { __esModule: true, default: () => api };
});

jest.mock("components/tab/Tab", () => ({
  __esModule: true,
  default: ({ items }: any) => (
    <div>{items.find((item: any) => item.key === "activities")?.element}</div>
  ),
}));

jest.mock("./AltFormList", () => ({
  __esModule: true,
  default: ({ onRespondForm, onOpenSheet }: any) => (
    <div>
      <div>활동 목록</div>
      <button onClick={() => onRespondForm("form1")}>양식 열기</button>
      <button onClick={() => onOpenSheet("form1")}>기록 열기</button>
    </div>
  ),
}));

jest.mock("./AltFormRenderer", () => ({
  __esModule: true,
  default: ({ onBack, formId }: any) => (
    <div>
      <div>양식 화면 {formId}</div>
      <button onClick={onBack}>화면 뒤로</button>
    </div>
  ),
}));

jest.mock("./AltSheetView", () => ({
  __esModule: true,
  default: ({ onFormDeselect }: any) => (
    <div>
      <div>기록 화면</div>
      <button onClick={onFormDeselect}>기록 뒤로</button>
    </div>
  ),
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
  name: "보드",
  school: "s",
  members: [{ user: "u1", role: "reader" }],
  chatEnabled: false,
};

function setup(initialEntries: any[]) {
  const router = createMemoryRouter(
    [
      {
        path: "/a/s/boards/:id",
        element: <AltBoardView board={board} />,
      },
      { path: "/a/s/before", element: <div>이전 페이지</div> },
    ],
    { initialEntries, initialIndex: initialEntries.length - 1 }
  );
  act(() => {
    root.render(<RouterProvider router={router} />);
  });
  return router;
}

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const has = (text: string) => (container.textContent || "").includes(text);

function click(text: string) {
  const btn = Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === text
  );
  if (!btn) throw new Error(`button not found: ${text}`);
  act(() => {
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("활동 상세 화면 뒤로 가기", () => {
  it("양식을 연 뒤 뒤로 단추(history back)를 누르면 활동 목록으로 돌아온다", async () => {
    const router = setup(["/a/s/before", "/a/s/boards/b1#활동"]);
    await flush();
    expect(has("활동 목록")).toBe(true);

    click("양식 열기");
    await flush();
    expect(has("양식 화면 form1")).toBe(true);

    await act(async () => {
      await router.navigate(-1);
    });
    await flush();

    expect(has("양식 화면 form1")).toBe(false);
    expect(has("활동 목록")).toBe(true);
    expect(router.state.location.pathname).toBe("/a/s/boards/b1");
    expect(router.state.location.search).toBe("");
  });

  it("양식 화면의 < 단추도 목록으로 돌아가고, 기록이 한 칸 되돌아간다", async () => {
    const router = setup(["/a/s/before", "/a/s/boards/b1#활동"]);
    await flush();
    click("양식 열기");
    await flush();

    click("화면 뒤로");
    await flush();
    expect(has("활동 목록")).toBe(true);
    expect(router.state.location.search).toBe("");

    // 한 번 더 뒤로 가면 보드에 들어오기 전 페이지로 간다 (목록이 두 번 쌓이지 않음)
    await act(async () => {
      await router.navigate(-1);
    });
    await flush();
    expect(has("이전 페이지")).toBe(true);
  });

  it("기록 화면에서도 뒤로 단추를 누르면 활동 목록으로 돌아온다", async () => {
    const router = setup(["/a/s/before", "/a/s/boards/b1#활동"]);
    await flush();
    click("기록 열기");
    await flush();
    expect(has("기록 화면")).toBe(true);

    await act(async () => {
      await router.navigate(-1);
    });
    await flush();
    expect(has("활동 목록")).toBe(true);
  });

  it("링크로 바로 연 양식에서 < 단추를 누르면 목록으로 바꿔 보여준다", async () => {
    const router = setup([
      "/a/s/before",
      "/a/s/boards/b1?form=form1&mode=respond#활동",
    ]);
    await flush();
    expect(has("양식 화면 form1")).toBe(true);

    click("화면 뒤로");
    await flush();
    expect(has("활동 목록")).toBe(true);
    expect(router.state.location.search).toBe("");
  });
});
