/** 「로그아웃」은 묻고 나서 로그아웃한다. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NavProfile } from "./sidebar.components";

const mockLogout = jest.fn();
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { _id: "u1", academyId: "alpha", auth: "member", userName: "김교사" } }) }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({ UserAPI: { Logout: mockLogout } }) }));

const place = window.location;
beforeEach(() => {
  mockLogout.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(window, "location", { configurable: true, value: { ...place, replace: jest.fn() } });
});
afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: place });
  jest.restoreAllMocks();
});
const press = () => {
  render(<NavProfile />);
  fireEvent.click(screen.getByRole("button", { name: "로그아웃" }));
};

test("「취소」하면 그대로 있다", () => {
  const ask = jest.spyOn(window, "confirm").mockReturnValue(false);
  press();
  expect(ask).toHaveBeenCalledWith("로그아웃할까요?");
  expect(mockLogout).not.toHaveBeenCalled();
});

test.each([["되면", undefined], ["서버가 답하지 않아도", new Error("x")]])("%s 로그인 화면으로 간다", async (_, failure) => {
  if (failure) mockLogout.mockRejectedValue(failure);
  jest.spyOn(window, "confirm").mockReturnValue(true);
  press();
  await waitFor(() => expect(window.location.replace).toHaveBeenCalledWith("/alpha/login"));
});
