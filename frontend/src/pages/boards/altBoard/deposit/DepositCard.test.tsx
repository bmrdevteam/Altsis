import { fireEvent, render, screen } from "@testing-library/react";
import DepositCard from "./DepositCard";

const value = { bank: "004", account: "000-0000-0000", holder: "예시학교", amount: 12000 };
const writeText = jest.fn();
const share = jest.fn();
const account = () => screen.getByRole("button", { name: /000-0000-0000/ });
const show = (extra = {}) => render(<DepositCard label="버스비" value={value} {...extra} />);

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  share.mockReset().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText }, share });
});
afterEach(() => {
  delete (navigator as { share?: unknown }).share;
  jest.restoreAllMocks();
});

test("계좌나 복사를 누르면 은행 이름과 계좌를 복사한다", async () => {
  show();
  fireEvent.click(account());
  expect(await screen.findByText("복사했어요")).toBeInTheDocument();
  expect(writeText).toHaveBeenCalledWith("국민은행 000-0000-0000");
  fireEvent.click(screen.getByRole("button", { name: "복사했어요" }));
  expect(writeText).toHaveBeenCalledTimes(2);
});

test("공유는 기기의 공유 창에 금액과 계좌를 넘긴다", () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: "공유" }));
  expect(share).toHaveBeenCalledWith({ text: "버스비 12,000원\n국민은행 000-0000-0000\n예시학교" });
});

test("화면을 떠나는 링크가 없다", () => {
  const { container } = show();
  expect(container.querySelector("a")).toBeNull();
});

test("공유 창을 닫으면 조용히 있고, 실패하면 알린다", async () => {
  const quiet = jest.spyOn(console, "error").mockImplementation(() => undefined);
  share.mockRejectedValueOnce(Object.assign(new Error("closed"), { name: "AbortError" }));
  show();
  fireEvent.click(screen.getByRole("button", { name: "공유" }));
  await screen.findByRole("button", { name: "복사" });
  expect(quiet).not.toHaveBeenCalled();
  share.mockRejectedValueOnce(new Error("denied"));
  fireEvent.click(screen.getByRole("button", { name: "공유" }));
  expect(await screen.findByText("공유하지 못했어요")).toBeInTheDocument();
});

test("복사하지 못하면 알린다", async () => {
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  writeText.mockRejectedValue(new Error("denied"));
  show();
  fireEvent.click(account());
  expect(await screen.findByText("복사하지 못했어요")).toBeInTheDocument();
});

test("공유 창이 없는 브라우저에서는 복사만 보인다", () => {
  delete (navigator as { share?: unknown }).share;
  show({ value: { ...value, amount: undefined } });
  expect(screen.getByRole("button", { name: "복사" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "공유" })).toBeNull();
});

test("금액을 고르기 전에는 누를 수 없고, 계좌가 비면 아무것도 보이지 않는다", () => {
  const { rerender, container } = show({ idle: true });
  expect(account()).toBeDisabled();
  expect(screen.queryByRole("button", { name: "복사" })).toBeNull();
  rerender(<DepositCard label="버스비" value={{ ...value, account: "" }} />);
  expect(container).toBeEmptyDOMElement();
});
