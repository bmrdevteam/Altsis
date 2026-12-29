/**
 * 템플릿을 적용하면 편집 화면으로 가고, 결재자·회람 대상을 되살리지 못한 자리가 있으면 그 수를 한 줄로 알린다(#2786).
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltBoardView from "./AltBoardView";

jest.mock("socket.io-client", () => ({
  io: () => ({ on: jest.fn(), emit: jest.fn(), disconnect: jest.fn() }),
}));
jest.mock("contexts/authContext", () => ({
  useAuthMaybe: () => null,
  useAuth: () => ({
    currentUser: { _id: "u1", academyId: "a", auth: "member" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "teacher" },
  }),
}));
jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: "modern" }),
}));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "/a/s" }));
jest.mock("hooks/useRegisterAlterSnapshot", () => ({
  __esModule: true,
  default: () => undefined,
}));
jest.mock("hooks/useAPIv2", () => {
  const ok = (v: any) => () => Promise.resolve(v);
  const api = {
    AltFormAPI: { RAltForms: ok({ forms: [] }) },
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
let mockPeople: any;
jest.mock("./AltFormList", () => ({
  __esModule: true,
  default: ({ onTemplateApplied }: any) => (
    <div>
      <div>활동 목록</div>
      <button
        onClick={() =>
          onTemplateApplied({ _id: "new1", title: "독서 기록" }, mockPeople)
        }
      >
        템플릿 적용
      </button>
    </div>
  ),
}));
jest.mock("./AltFormBuilder", () => ({
  __esModule: true,
  default: ({ formId }: any) => <div>편집 화면 {formId}</div>,
}));
jest.mock("./AltFormRenderer", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("./AltSheetView", () => ({ __esModule: true, default: () => null }));
jest.mock("./AltDocsView", () => ({ __esModule: true, default: () => null }));
jest.mock("./BoardChatContainer", () => ({
  __esModule: true,
  default: () => null,
}));

// 보드를 만든 사람은 보드 관리자다(활동을 만들고 고칠 수 있다)
const board: any = {
  _id: "b1",
  name: "보드",
  school: "s",
  creator: "u1",
  members: [],
  chatEnabled: false,
};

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

async function applyTemplate(people: any) {
  mockPeople = people;
  const router = createMemoryRouter(
    [{ path: "/a/s/boards/:id", element: <AltBoardView board={board} /> }],
    {
      initialEntries: ["/a/s/boards/b1#activities"],
    },
  );
  await act(async () => {
    root.render(<RouterProvider router={router} />);
  });
  const button = Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === "템플릿 적용",
  );
  if (!button) throw new Error("활동 목록이 그려지지 않았다");
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  return router;
}

describe("템플릿 적용 뒤", () => {
  it("편집 화면으로 가고, 되살리지 못한 자리 수를 한 줄로 알린다", async () => {
    const router = await applyTemplate({ restored: 1, missing: 2 });
    expect(container.textContent).toContain("편집 화면 new1");
    expect(router.state.location.search).toBe("?form=new1&mode=edit");
    expect(container.textContent).toContain(
      "다시 지정할 결재자·회람 대상 2자리",
    );
  });

  it("모두 되살렸으면 알림 없이 편집 화면만 연다", async () => {
    await applyTemplate({ restored: 2, missing: 0 });
    expect(container.textContent).toContain("편집 화면 new1");
    expect(container.textContent).not.toContain("다시 지정할");
  });
});
