import { fireEvent, render, screen } from "@testing-library/react";
import { isTouchDevice } from "utils/touchInput";
import DepositCard from "./DepositCard";

jest.mock("utils/touchInput", () => ({ isTouchDevice: jest.fn() }));

const value = { bank: "004", account: "000-0000-0000", holder: "예시학교", amount: 12000 };
const writeText = jest.fn();
const card = () => screen.getByRole("button", { name: /000-0000-0000/ });

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
});

test("PC에서는 계좌만 복사한다", async () => {
  (isTouchDevice as jest.Mock).mockReturnValue(false);
  render(<DepositCard value={value} />);
  fireEvent.click(card());
  expect(await screen.findByText("복사했어요")).toBeInTheDocument();
  expect(writeText).toHaveBeenCalledWith("000-0000-0000");
  expect(screen.queryByText("카카오페이")).toBeNull();
});

test("휴대폰에서는 복사한 뒤 앱을 고른다", async () => {
  (isTouchDevice as jest.Mock).mockReturnValue(true);
  render(<DepositCard value={value} />);
  fireEvent.click(card());
  expect(await screen.findByRole("link", { name: "카카오페이" })).toHaveAttribute("href", expect.stringContaining("bank_code=004"));
  expect(screen.getByRole("link", { name: "토스" })).toHaveAttribute("href", expect.stringContaining("supertoss://send"));
  fireEvent.click(screen.getByRole("button", { name: /다른 은행 앱/ }));
  expect(screen.queryByText("카카오페이")).toBeNull();
});

test("복사하지 못해도 앱은 고를 수 있고, 실패를 알린다", async () => {
  (isTouchDevice as jest.Mock).mockReturnValue(true);
  const quiet = jest.spyOn(console, "error").mockImplementation(() => undefined);
  writeText.mockRejectedValue(new Error("denied"));
  render(<DepositCard value={value} />);
  fireEvent.click(card());
  expect(await screen.findByRole("link", { name: "토스" })).toBeInTheDocument();
  expect(screen.getAllByText("복사하지 못했어요").length).toBeGreaterThan(0);
  quiet.mockRestore();
});

test("계좌가 비어 있으면 아무것도 보이지 않는다", () => {
  const { container } = render(<DepositCard value={{ ...value, account: "" }} />);
  expect(container).toBeEmptyDOMElement();
});
