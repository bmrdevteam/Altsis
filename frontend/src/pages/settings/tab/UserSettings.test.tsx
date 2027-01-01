import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import i18n from "i18n";
import UserSettings from "./UserSettings";

const mockUserAPI = { UUserEmail: jest.fn(), UUserTel: jest.fn(), UUserPassword: jest.fn(), UUserProfile: jest.fn() };
const mockSetCurrentUser = jest.fn();
let mockUser: Record<string, unknown> = {};
let mockLanguageOn = true;

jest.mock("hooks/useDatabase", () => () => ({ U: jest.fn() }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({ UserAPI: mockUserAPI }),
}));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: mockUser,
    setCurrentUser: mockSetCurrentUser,
    currentSchool: { academyFeatures: { i18nEnabled: mockLanguageOn, defaultLocale: "ko" } },
  }),
}));

const open = (path = "/settings") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <UserSettings />
    </MemoryRouter>
  );
const groups = () => screen.getAllByRole("heading", { level: 3 }).map((el) => el.textContent);

beforeEach(async () => {
  jest.clearAllMocks();
  mockLanguageOn = true;
  mockUser = {
    _id: "u1",
    userId: "haneul",
    userName: "김하늘",
    auth: "member",
    email: "haneul@example.com",
    tel: "010-0000-0000",
    snsId: { google: "google@example.com" },
    schools: [{ school: "s1", schoolId: "example", schoolName: "예시학교" }],
  };
  (window as unknown as { SUCCESS_MESSAGE: string }).SUCCESS_MESSAGE = "success";
  window.alert = jest.fn();
  await i18n.changeLanguage("ko");
});

test("계정에 딸린 것을 한 화면에 차례로 보인다", () => {
  open();
  expect(groups()).toEqual(["연락처", "로그인", "등록된 학교", "언어"]);
  ["김하늘", "멤버", "haneul@example.com", "010-0000-0000", "google@example.com", "예시학교", "example"].forEach(
    (text) => expect(screen.getByText(text)).toBeTruthy()
  );
});

test("학부모 전용 계정의 등급은 「학부모」다", () => {
  mockUser = { ...mockUser, isParent: true };
  open();
  expect(screen.getByText("학부모")).toBeTruthy();
  expect(screen.queryByText("멤버")).toBeNull();
});

test("구글 연결이 없으면 없다고 적고, 언어를 끈 학원과 학교가 없는 계정은 그 묶음이 없다", () => {
  mockUser = { ...mockUser, snsId: undefined, schools: [] };
  mockLanguageOn = false;
  open();
  expect(screen.getByText("연결 안 됨")).toBeTruthy();
  expect(groups()).toEqual(["연락처", "로그인"]);
});

test("영어 화면에는 한국어가 섞이지 않는다", async () => {
  await i18n.changeLanguage("en");
  mockUser = { ...mockUser, userName: "Haneul", schools: [{ school: "s1", schoolId: "example", schoolName: "Example" }] };
  const { container } = open();
  // 언어 이름 「한국어」는 어느 화면에서나 제 이름으로 적는다.
  expect((container.textContent ?? "").replace("한국어", "")).not.toMatch(/[가-힣]/);
  expect(groups()).toEqual(["Contact", "Sign-in", "Schools", "Language"]);
});

test.each([
  ["social", "로그인"],
  ["security", "로그인"],
  ["school", "등록된 학교"],
  ["language", "언어"],
])("옛 주소 ?tab=%s는 「%s」 자리로 옮긴다", (tab, title) => {
  const scroll = jest.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  open(`/settings?tab=${tab}`);
  expect(scroll).toHaveBeenCalledTimes(1);
  expect(within(scroll.mock.instances[0] as unknown as HTMLElement).getByRole("heading").textContent).toBe(title);
  scroll.mockRestore();
});

test("이메일을 고치면 바뀐 값을 계정에 담고 창을 닫는다", async () => {
  mockUserAPI.UUserEmail.mockResolvedValue({ email: "new@example.com" });
  open();
  fireEvent.click(screen.getByRole("button", { name: "이메일 수정" }));
  const input = screen.getByDisplayValue("haneul@example.com");

  fireEvent.change(input, { target: { value: "틀린 주소" } });
  fireEvent.click(screen.getByRole("button", { name: "수정" }));
  expect(mockUserAPI.UUserEmail).not.toHaveBeenCalled();

  fireEvent.change(input, { target: { value: "new@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "수정" }));
  await waitFor(() => expect(mockSetCurrentUser).toHaveBeenCalledWith({ ...mockUser, email: "new@example.com" }));
  expect(mockUserAPI.UUserEmail).toHaveBeenCalledWith({ params: { uid: "u1" }, data: { email: "new@example.com" } });
  await waitFor(() => expect(screen.queryByDisplayValue("haneul@example.com")).toBeNull());
});

test("비밀번호 줄은 누르면 창이 열릴 뿐, 바로 바꾸지 않는다", () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "비밀번호 재설정" }));
  expect(screen.getByText("현재 비밀번호")).toBeTruthy();
  expect(mockUserAPI.UUserPassword).not.toHaveBeenCalled();
});
