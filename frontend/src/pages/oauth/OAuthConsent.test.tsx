import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import OAuthConsent from "./OAuthConsent";
import { pendingConsentPath } from "./pendingConsent";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };
let mockUser: Record<string, unknown> | undefined;

jest.mock("hooks/useDatabase", () => () => mockDb);
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: mockUser,
    currentSeason: { _id: "season1" },
    currentRegistration: { role: "teacher", year: "2026", term: "2학기" },
  }),
}));

let root: Root;
let container: HTMLDivElement;
const assign = jest.fn();

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const mount = async (search = "?request=sealed.req") => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[`/oauth/consent${search}`]}>
        <Routes>
          <Route path="/oauth/consent" element={<OAuthConsent />} />
          <Route path="/login" element={<p>로그인 화면</p>} />
        </Routes>
      </MemoryRouter>,
    );
  });
  await flush();
};

const click = async (name: string) => {
  const target = Array.from(container.querySelectorAll("button")).find(
    (el) => el.textContent?.trim() === name,
  )!;
  await act(async () => {
    target.click();
  });
  await flush();
};

const info = (extra = {}) => ({
  clientName: "Claude",
  redirectHost: "claude.ai",
  loopbackOnly: false,
  scope: "altsis.read",
  mcpEnabled: true,
  tools: [{ name: "list_my_tasks", label: "내 할 일" }],
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  mockUser = {
    _id: "u1",
    userName: "조은길",
    academyId: "alt",
    auth: "member",
    schools: [
      { school: "s1", schoolName: "햇살중" },
      { school: "s2", schoolName: "알트고" },
    ],
    registrations: [
      { season: "season1", school: "s1", year: "2026", term: "2학기", isActivated: true, role: "teacher" },
      { season: "season2", school: "s2", year: "2026", term: "2학기", isActivated: true, role: "teacher" },
    ],
  };
  mockDb.R.mockResolvedValue(info());
  mockDb.C.mockResolvedValue({ redirect: "https://claude.ai/api/mcp/auth_callback?code=c" });
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, assign },
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("앱 이름과 돌아갈 곳을 보여 주고, 허용하면 앱으로 돌아간다", async () => {
  await mount();
  expect(mockDb.R).toHaveBeenCalledWith({ location: "oauth/consent?request=sealed.req" });
  expect(container.textContent).toContain("Claude");
  expect(container.textContent).toContain("claude.ai");
  expect(container.textContent).toContain("햇살중 · 2026 2학기");
  await click("허용");
  expect(mockDb.C).toHaveBeenCalledWith({
    location: "oauth/consent",
    data: { request: "sealed.req", season: "season1", approve: true },
  });
  expect(assign).toHaveBeenCalledWith("https://claude.ai/api/mcp/auth_callback?code=c");
});

it("연결할 학교·학기를 고르면 그 학기로 연결한다(다른 학교로 묶이던 일)", async () => {
  await mount();
  const select = container.querySelector("select") as HTMLSelectElement;
  await act(async () => {
    select.value = "season2";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(container.textContent).toContain("알트고 · 2026 2학기의 권한으로");
  await click("허용");
  expect(mockDb.C).toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ season: "season2" }) }),
  );
});

it("거절도 앱으로 돌려보낸다", async () => {
  await mount();
  await click("거절");
  expect(mockDb.C).toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ approve: false }) }),
  );
});

it("학원 스위치가 꺼져 있으면 허용할 수 없다", async () => {
  mockDb.R.mockResolvedValue(info({ mcpEnabled: false }));
  await mount();
  const allow = Array.from(container.querySelectorAll("button")).find(
    (el) => el.textContent?.trim() === "허용",
  ) as HTMLButtonElement;
  expect(allow.disabled).toBe(true);
  expect(container.textContent).toContain("외부 AI 연결이 꺼져 있습니다");
});

it("이 컴퓨터 앱이면 경고를 보인다", async () => {
  mockDb.R.mockResolvedValue(info({ loopbackOnly: true, redirectHost: "localhost:33418" }));
  await mount();
  expect(container.textContent).toContain("이 컴퓨터에서 실행되는 앱");
});

it("서버가 거절하면 까닭을 보이고 앱으로 보내지 않는다", async () => {
  mockDb.C.mockRejectedValue({ response: { data: { message: "연결된 앱은 한 사람당 10개까지입니다." } } });
  await mount();
  await click("허용");
  expect(container.textContent).toContain("10개까지");
  expect(assign).not.toHaveBeenCalled();
});

it("로그인하지 않았으면 요청을 기억하고 로그인 화면으로 간다", async () => {
  mockUser = undefined;
  await mount();
  expect(container.textContent).toContain("로그인 화면");
  expect(pendingConsentPath()).toBe("/oauth/consent?request=sealed.req");
  expect(mockDb.R).not.toHaveBeenCalled();
});
