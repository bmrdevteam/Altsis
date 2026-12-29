import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import i18n from "i18n";
import { setGuestAcademy } from "i18n/guestAcademy";
import I18nSync from "i18n/I18nSync";
import Login from "./Login";

const mockAcademyAPI = { RAcademy: jest.fn() };
const mockUserAPI = { LoginLocal: jest.fn() };
const mockAlertError = jest.fn();

jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ AcademyAPI: mockAcademyAPI, UserAPI: mockUserAPI }),
  ALERT_ERROR: (err: unknown) => mockAlertError(err),
}));
jest.mock("hooks/useGoogleLogin", () => ({ GoogleLoginBtn: () => null }));
jest.mock("contexts/authContext", () => ({ useAuthMaybe: () => undefined }));

const korean = {
  academyId: "alt",
  academyName: "가나학원",
  i18nEnabled: false,
  defaultLocale: "ko",
};
const english = { ...korean, i18nEnabled: true, defaultLocale: "en" };

/** 늦게 오는 답. 답이 오기 전의 화면을 볼 수 있다. */
const later = () => {
  let resolve: (value: unknown) => void = () => {};
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
};

const open = () =>
  render(
    <I18nSync>
      <MemoryRouter initialEntries={["/alt/login"]}>
        <Routes>
          <Route path="/login" element={<p>학원 고르기</p>} />
          <Route path="/:pid/login" element={<Login />} />
        </Routes>
      </MemoryRouter>
    </I18nSync>,
  );
const fields = () => screen.queryAllByPlaceholderText<HTMLInputElement>(/./);

beforeEach(() => {
  jest.clearAllMocks();
  mockUserAPI.LoginLocal.mockRejectedValue({
    response: { status: 401, data: {} },
  });
});
afterEach(async () => {
  act(() => setGuestAcademy(null));
  await act(async () => {
    await i18n.changeLanguage("ko");
  });
});

test.each([
  ["한국어 학원", korean],
  ["영어 학원", english],
])(
  "%s: 처음 보인 칸에 바로 쓴 아이디와 비밀번호로 로그인한다",
  async (_, academy) => {
    const answer = later();
    mockAcademyAPI.RAcademy.mockReturnValue(answer.promise);
    open();
    expect(fields()).toHaveLength(0); // 학원을 알기 전에는 쓸 칸이 없으니 지워질 글도 없다
    await waitFor(() => expect(mockAcademyAPI.RAcademy).toHaveBeenCalled());
    expect(fields()).toHaveLength(0);

    await act(async () => answer.resolve({ academy }));
    await waitFor(() => expect(fields()).toHaveLength(2));
    const [id, password] = fields();
    await userEvent.type(id, "teacher1");
    await userEvent.type(password, "Teacher1!");
    expect(fields()).toEqual([id, password]); // 그 칸이 그대로다
    expect([id.value, password.value]).toEqual(["teacher1", "Teacher1!"]);
    expect(screen.getByText("가나학원")).toBeInTheDocument();

    await userEvent.type(password, "{Enter}");
    await waitFor(() =>
      expect(mockUserAPI.LoginLocal).toHaveBeenCalledWith({
        data: expect.objectContaining({
          academyId: "alt",
          userId: "teacher1",
          password: "Teacher1!",
        }),
      }),
    );
    expect(mockAcademyAPI.RAcademy).toHaveBeenCalledTimes(1);
  },
);

test("학원을 읽지 못하면 이유를 알리고 학원 고르기로 간다", async () => {
  const missing = { response: { status: 404 } };
  mockAcademyAPI.RAcademy.mockRejectedValue(missing);
  open();
  expect(await screen.findByText("학원 고르기")).toBeInTheDocument();
  expect(mockAlertError).toHaveBeenCalledWith(missing);
});

test("비밀번호 관리자와 화면 낭독기가 아이디·비밀번호 칸을 알아본다", async () => {
  mockAcademyAPI.RAcademy.mockResolvedValue({ academy: korean });
  open();
  expect(await screen.findByLabelText(/아이디/)).toHaveAttribute("autocomplete", "username");
  expect(screen.getByLabelText(/비밀번호/)).toHaveAttribute("autocomplete", "current-password");
});
