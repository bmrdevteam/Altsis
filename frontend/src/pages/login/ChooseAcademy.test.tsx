import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ChooseAcademy from "./ChooseAcademy";

const mockAcademyAPI = { RAcademy: jest.fn() };
const mockUserAPI = { RMySelf: jest.fn() };
const mockAlertError = jest.fn();

jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ AcademyAPI: mockAcademyAPI, UserAPI: mockUserAPI }),
  ALERT_ERROR: (err: unknown) => mockAlertError(err),
}));
jest.mock("contexts/authContext", () => ({ useAuthMaybe: () => undefined }));

const open = async () => {
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<ChooseAcademy />} />
        <Route path="/:pid/login" element={<p>로그인 화면</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return screen.findByPlaceholderText("아카데미 ID");
};

beforeEach(() => {
  mockUserAPI.RMySelf.mockRejectedValue(new Error("로그인 전"));
  mockAcademyAPI.RAcademy.mockResolvedValue({ academy: { academyId: "alt" } });
});

test("아카데미 ID를 넣고 Enter를 누르면 로그인 화면으로 간다", async () => {
  const input = await open();
  await userEvent.type(input, " alt {Enter}");
  expect(await screen.findByText("로그인 화면")).toBeInTheDocument();
  expect(mockAcademyAPI.RAcademy.mock.calls).toEqual([[{ query: { academyId: "alt" } }]]);
});

test("「입장」을 눌러도 똑같이 한 번만 간다", async () => {
  const input = await open();
  await userEvent.type(input, " alt ");
  await userEvent.click(screen.getByRole("button", { name: "입장" }));
  expect(await screen.findByText("로그인 화면")).toBeInTheDocument();
  expect(mockAcademyAPI.RAcademy.mock.calls).toEqual([[{ query: { academyId: "alt" } }]]);
});

test("없는 아카데미면 Enter를 눌러도 이유를 알리고 그대로 머문다", async () => {
  const missing = new Error("없는 아카데미");
  mockAcademyAPI.RAcademy.mockRejectedValue(missing);
  const input = await open();
  await userEvent.type(input, "none{Enter}");
  await waitFor(() => expect(mockAlertError).toHaveBeenCalledWith(missing));
  expect(input).toBeInTheDocument();
});

test("휴대폰 키보드의 Enter 자리에 「이동」을 띄운다", async () => {
  expect(await open()).toHaveAttribute("enterkeyhint", "go");
});
