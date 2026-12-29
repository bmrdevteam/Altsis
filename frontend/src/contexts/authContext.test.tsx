/** 브라우저에 둔 기록의 주인: 로그인한 계정을 정하고, 세션이 끊기면 비운다 */
import { act, render, screen, waitFor } from "@testing-library/react";
import { accountLocal, setStorageAccount } from "utils/accountStorage";
import { AuthProvider } from "./authContext";

const mockMe = jest.fn();
let mockResume: () => void = () => {};

jest.mock("components/loading/Loading", () => ({ __esModule: true, default: () => <div>불러오는 중</div> }));
jest.mock("react-cookie", () => ({ useCookies: () => [{}, jest.fn(), jest.fn()] }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ UserAPI: { RMySelf: mockMe }, SchoolAPI: {}, SeasonAPI: {}, RegistrationAPI: {} }),
}));
jest.mock("utils/tabResume", () => ({
  installTabResumeListener: (onResume: () => void) => {
    mockResume = onResume;
    return () => {};
  },
}));
jest.mock("utils/sessionAuth", () => ({
  ...jest.requireActual("utils/sessionAuth"),
  decideResumeSessionCheck: () => "check",
}));

/** 첫 화면을 그릴 때 이미 그 사람 것만 보여야 한다 */
const Recent = () => <div data-testid="recent">{accountLocal.getItem("recent") ?? "없음"}</div>;
const show = async (userId: string) => {
  mockMe.mockResolvedValue({ user: { _id: userId, academyId: "a", academyName: "학원", schools: [], registrations: [] } });
  const view = render(
    <AuthProvider>
      <Recent />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByTestId("recent")).toBeTruthy());
  return view;
};

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, "", "/a/login"); // 세션이 끊긴 뒤의 화면 옮기기는 여기서 보지 않는다
});
afterEach(() => setStorageAccount(null));

test("로그인한 사람의 기록만 보이고, 주인 없이 남은 옛 기록은 지운다", async () => {
  localStorage.setItem("commandPaletteRecent", JSON.stringify([{ label: "김별" }]));
  setStorageAccount("teacher");
  accountLocal.setItem("recent", "교사가 찾은 사람");

  const first = await show("student");
  expect(screen.getByTestId("recent").textContent).toBe("없음");
  expect(localStorage.getItem("commandPaletteRecent")).toBeNull();
  first.unmount();

  await show("teacher");
  expect(screen.getByTestId("recent").textContent).toBe("교사가 찾은 사람");
});

test("로그아웃을 누르지 않고 세션이 끊겨도 기록을 읽을 수 없다", async () => {
  await show("teacher");
  accountLocal.setItem("recent", "교사가 찾은 사람");
  mockMe.mockRejectedValue({ response: { status: 401 } });
  await act(async () => mockResume());
  expect(accountLocal.getItem("recent")).toBeNull();
});
