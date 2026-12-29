/** 소유자가 Altsis 첫 페이지와 도입에 보일 홈페이지를 고른다. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PlatformFrontSection from "./PlatformFrontSection";

const mockApi = { RPlatformFront: jest.fn(), UPlatformFront: jest.fn() };
const mockAlertError = jest.fn();
jest.mock("hooks/usePlatformFrontAPI", () => ({ __esModule: true, default: () => mockApi }));
jest.mock("hooks/useAPIv2", () => ({ ALERT_ERROR: (err: unknown) => mockAlertError(err) }));

beforeEach(() => {
  jest.clearAllMocks();
  window.alert = jest.fn();
  mockApi.RPlatformFront.mockResolvedValue({ home: { address: "bmr/old", open: false }, start: { address: "", open: false } });
});

test("닫힌 주소를 알리고, 새 주소를 저장한다", async () => {
  mockApi.UPlatformFront.mockResolvedValue({ home: { address: "bmr/altsis", open: true }, start: { address: "", open: false } });
  render(<PlatformFrontSection />);
  const input = await screen.findByLabelText("첫 페이지");
  expect(screen.getByText(/지금 열리지 않는 주소/)).toBeInTheDocument();
  fireEvent.change(input, { target: { value: " https://altsis.org/sites/bmr/altsis " } });
  fireEvent.click(screen.getAllByRole("button", { name: "저장" })[0]);
  await waitFor(() => expect(input).toHaveValue("bmr/altsis"));
  expect(mockApi.UPlatformFront).toHaveBeenCalledWith("home", "https://altsis.org/sites/bmr/altsis");
  expect(screen.queryByText(/지금 열리지 않는 주소/)).toBeNull();
});

test("열리지 않는 주소면 적은 글을 남기고 알린다. 처음 파일은 받을 수 있다", async () => {
  mockApi.UPlatformFront.mockRejectedValue(new Error("닫힘"));
  render(<PlatformFrontSection />);
  const input = await screen.findByLabelText("도입");
  fireEvent.change(input, { target: { value: "bmr/none" } });
  fireEvent.click(screen.getAllByRole("button", { name: "저장" })[1]);
  await waitFor(() => expect(mockAlertError).toHaveBeenCalled());
  expect(input).toHaveValue("bmr/none");
  expect(screen.getByRole("link", { name: "첫 페이지" })).toHaveAttribute("href", "/altsis/home.html");
});
