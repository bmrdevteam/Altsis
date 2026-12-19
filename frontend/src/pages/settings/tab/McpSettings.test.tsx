import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import McpSettings from "./McpSettings";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };

jest.mock("hooks/useDatabase", () => () => mockDb);
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentSeason: { _id: "season1" },
    currentRegistration: { role: "teacher" },
  }),
}));

let root: Root;
let container: HTMLDivElement;

const later = new Date(Date.now() + 86400000).toISOString();
const token = (id: string, name: string) => ({
  _id: id,
  name,
  hint: "abcd",
  active: true,
  expiresAt: later,
  createdAt: new Date().toISOString(),
});
let tokens = [token("old", "예전 토큰")];
let apps: Record<string, unknown>[] = [];
let inbox: any = null;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const mount = async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<McpSettings />);
  });
  await flush();
};

const press = async (find: (el: HTMLButtonElement) => boolean) => {
  const target = Array.from(container.querySelectorAll("button")).find(find)!;
  await act(async () => {
    target.click();
  });
  await flush();
};
const click = (name: string) => press((el) => el.textContent?.trim() === name);
const revoke = (name: string) =>
  press((el) => el.getAttribute("aria-label") === `끄기: ${name}`);

const box = () => container.querySelector('[aria-label="새 토큰"]');

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(window, "confirm").mockReturnValue(true);
  tokens = [token("old", "예전 토큰")];
  apps = [
    {
      _id: "g1",
      name: "Claude",
      host: "claude.ai",
      season: "season1",
      expiresAt: later,
      active: true,
    },
  ];
  inbox = {
    academyOn: true,
    mcpOn: true,
    mailOn: true,
    setting: { enabled: false, emailNotify: false, webhookUrl: "", hasWebhookKey: false, version: 4, lastWake: null },
    version: 4,
    requests: [{ id: "req_1", kind: "document", kindLabel: "문서", title: "가정통신문", status: "waiting", createdAt: later, pagePath: "/inbox/altsis_irq_eval.x" }],
    kinds: [],
  };
  mockDb.U.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
    inbox = { ...inbox, setting: { ...inbox.setting, enabled: data.enabled === true } };
    return { setting: inbox.setting };
  });
  mockDb.R.mockImplementation(async ({ location }: { location: string }) =>
    location.startsWith("ai/alter/inbox") ? inbox :
    location === "ai/alter/oauth-apps" ? { apps } : {
    tokens,
    mcpEnabled: true,
    tools: [],
    limits: { perUser: 5, name: 40, days: 90 },
  });
  mockDb.C.mockImplementation(async () => {
    const item = token("new", "MCP 연결");
    tokens = [item, ...tokens];
    return { token: "altsis_mcp_demo.secret", item };
  });
  mockDb.D.mockImplementation(async ({ location }: { location: string }) => {
    const id = location.split("/").pop();
    if (location.startsWith("ai/alter/oauth-apps/")) {
      apps = apps.map((row) => (row._id === id ? { ...row, active: false, revokedAt: later } : row));
      return { item: apps.find((row) => row._id === id) };
    }
    tokens = tokens.map((row) =>
      row._id === id ? { ...row, active: false } : row,
    );
    return { item: tokens.find((row) => row._id === id) };
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

it("방금 만든 토큰을 끄면 원문을 보여 주던 상자도 닫는다", async () => {
  await mount();
  await click("토큰 만들기");
  expect(box()?.textContent).toContain("altsis_mcp_demo.secret");
  await revoke("MCP 연결");
  expect(mockDb.D).toHaveBeenCalledWith({
    location: "ai/alter/access-tokens/new",
  });
  expect(box()).toBeNull();
  expect(container.textContent).not.toContain("altsis_mcp_demo.secret");
  expect(container.textContent).toContain("토큰을 껐습니다.");
});

it("다른 토큰을 끌 때는 방금 만든 토큰 상자를 그대로 둔다", async () => {
  await mount();
  await click("토큰 만들기");
  await revoke("예전 토큰");
  expect(box()?.textContent).toContain("altsis_mcp_demo.secret");
});

it("앱에서 로그인으로 연결한 앱을 보여 주고 끊을 수 있다", async () => {
  await mount();
  const list = () => container.querySelector('[aria-label="연결된 AI 앱"]');
  expect(list()?.textContent).toContain("Claude");
  expect(list()?.textContent).toContain("claude.ai");
  expect(list()?.textContent).toContain("연결됨");
  await press((el) => el.getAttribute("aria-label") === "끊기: Claude");
  expect(mockDb.D).toHaveBeenCalledWith({ location: "ai/alter/oauth-apps/g1" });
  expect(list()?.textContent).toContain("끊음");
  expect(container.textContent).toContain("연결을 끊었습니다.");
});

it("요청함을 켜고 맡긴 요청을 거둘 수 있다", async () => {
  mockDb.C.mockImplementation(async ({ location }: { location: string }) => {
    if (location.includes("/cancel")) {
      inbox = { ...inbox, requests: [{ ...inbox.requests[0], status: "cancelled" }] };
      return { request: inbox.requests[0] };
    }
    return {};
  });
  await mount();
  expect(mockDb.R).toHaveBeenCalledWith({ location: "ai/alter/inbox?season=season1" });
  expect(container.textContent).toContain("요청함 version");
  expect(container.querySelector('a[href="/inbox/altsis_irq_eval.x"]')?.textContent).toBe("요청 페이지");
  const toggle = Array.from(container.querySelectorAll("label")).find((el) =>
    el.textContent?.includes("내 요청함 켜기"),
  )!.querySelector("input") as HTMLInputElement;
  await act(async () => {
    toggle.click();
  });
  await flush();
  expect(mockDb.U).toHaveBeenCalledWith({ location: "ai/alter/inbox/setting", data: { enabled: true } });
  expect(container.textContent).toContain("요청함을 켰습니다.");
  await click("거두기");
  expect(mockDb.C).toHaveBeenCalledWith({ location: "ai/alter/inbox/requests/req_1/cancel", data: {} });
  expect(container.textContent).toContain("거둠");
});
