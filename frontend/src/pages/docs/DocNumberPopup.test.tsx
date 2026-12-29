/** 「번호와 서명」 창: 번호 규칙을 고쳐 저장하고, 서명을 올리고 바꾸고 지운다 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import DocNumberPopup from "./DocNumberPopup";

const mockApi = { RDocSetting: jest.fn(), UDocNumber: jest.fn(), CDocSign: jest.fn(), UDocSign: jest.fn(), DDocSign: jest.fn() };
const mockError = jest.fn();
jest.mock("hooks/useDocSettingAPI", () => ({ __esModule: true, default: () => mockApi }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: (err: unknown) => mockError(err) }));

const seal = { label: "직인", height: 18, url: "https://files/seal.png" };
const setting = (over = {}) => ({
  rule: { format: "{year}-{no}", digits: 4, startMonth: 1 },
  next: { "1": { year: 2026, seq: 7 }, "3": { year: 2025, seq: 31 }, "0": { year: 2026, seq: 310 } },
  signs: [seal],
  ...over,
});
const close = jest.fn();
const show = async () => {
  render(<DocNumberPopup school="s" setState={close} />);
  await screen.findByText("2026-0007");
};
const file = new File(["x"], "a.png", { type: "image/png" });

beforeEach(() => {
  jest.clearAllMocks();
  Object.values(mockApi).forEach((fn) => fn.mockResolvedValue(setting()));
  (URL as any).createObjectURL = () => "blob:1";
  (URL as any).revokeObjectURL = () => undefined;
});

it("규칙을 고치면 다음 문서 번호가 바로 바뀌고, 저장은 고친 규칙만 보낸다", async () => {
  await show();
  fireEvent.click(screen.getByRole("button", { name: "7" }));
  expect(screen.getByText("2026-7")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "매년 3월" }));
  expect(screen.getByText("2025-31")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "번호 뒤 글자" }), { target: { value: "호{}" } });
  expect(screen.getByText("2025-31호")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(close).toHaveBeenCalledWith(false));
  expect(mockApi.UDocNumber).toHaveBeenCalledWith("s", { format: "{year}-{no}호", digits: 0, startMonth: 3 }, undefined);
});

it("다음 번호를 고쳤을 때만 보낸다", async () => {
  await show();
  fireEvent.change(screen.getByLabelText("다음 번호"), { target: { value: "206번" } });
  expect(screen.getByText("2026-0206")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(mockApi.UDocNumber).toHaveBeenCalledWith("s", setting().rule, 206));
});

it("자리를 빼면 글자가 남고, 번호가 없으면 저장할 수 없다", async () => {
  await show();
  fireEvent.click(screen.getByRole("button", { name: "연도 빼기" }));
  expect(screen.getByText("-0007")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "번호 빼기" }));
  expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "+ 번호" }));
  expect(screen.getByRole("button", { name: "저장" })).toBeEnabled();
});

it("저장하지 못하면 창을 닫지 않는다", async () => {
  mockApi.UDocNumber.mockRejectedValue(new Error("x"));
  await show();
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(mockError).toHaveBeenCalled());
  expect(close).not.toHaveBeenCalled();
});

it("서명 파일을 고르고 이름을 적어 올린다", async () => {
  mockApi.CDocSign.mockResolvedValue(setting({ signs: [seal, { ...seal, label: "교장 서명" }] }));
  await show();
  fireEvent.click(screen.getByRole("button", { name: "추가" }));
  fireEvent.change(screen.getByLabelText("서명 파일"), { target: { files: [file] } });
  const name = screen.getByRole("textbox", { name: "이름" });
  fireEvent.change(name, { target: { value: " 교장 서명 " } });
  fireEvent.keyDown(name, { key: "Enter" });
  await screen.findByRole("button", { name: "교장 서명" });
  expect(mockApi.CDocSign).toHaveBeenCalledWith("s", "교장 서명", file);
});

it("서명을 누르면 크기, 교체, 삭제가 나온다", async () => {
  await show();
  fireEvent.click(screen.getByRole("button", { name: "직인" }));
  fireEvent.click(within(screen.getByRole("group", { name: "크기" })).getByRole("button", { name: "크게" }));
  await waitFor(() => expect(mockApi.UDocSign).toHaveBeenCalledWith("s", "직인", 27));

  await waitFor(() => expect(screen.getByRole("button", { name: "교체" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "교체" }));
  fireEvent.change(screen.getByLabelText("서명 파일"), { target: { files: [file] } });
  await waitFor(() => expect(mockApi.CDocSign).toHaveBeenCalledWith("s", "직인", file, true));

  const ask = jest.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  await waitFor(() => expect(screen.getByRole("button", { name: "삭제" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "삭제" }));
  expect(mockApi.DDocSign).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "삭제" }));
  await waitFor(() => expect(mockApi.DDocSign).toHaveBeenCalledWith("s", "직인"));
  ask.mockRestore();
});
