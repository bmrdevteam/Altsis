/** 계정 없이 받기 창: 켜고, 복사하고, 보관 기간과 목적을 정하고, 끈다. 단추는 켤 수 있는 사람에게만 보인다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import GuestLinkButton from "./GuestLinkButton";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({ SchoolAPI: {} }) }));
let mockAuth: Record<string, unknown> | null = null;
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth, useAuthMaybe: () => mockAuth }));
const mockApi: Record<string, jest.Mock> = { RGuestLink: jest.fn(), UGuestLink: jest.fn(), DGuestLink: jest.fn() };
jest.mock("hooks/useGuestAPI", () => ({ GuestAPI: new Proxy({}, { get: (_target, name: string) => (...args: unknown[]) => mockApi[name](...args) }) }));

const link = { path: "a/secret", until: "2027-02-01", purpose: "설명회", keepMonths: 6 };
const as = (role: string, guestSubmitEnabled: boolean) => {
  mockAuth = { currentUser: { auth: "member", schools: [] }, currentRegistration: { role }, currentSchool: { _id: "s", guestSubmitEnabled } };
};
const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

beforeEach(() => jest.clearAllMocks());

test("학교가 끈 기능은 교사에게, 켠 기능도 학생에게는 보이지 않는다", () => {
  as("teacher", false);
  const { container, rerender } = render(<GuestLinkButton formId="f" />);
  expect(container).toBeEmptyDOMElement();
  as("student", true);
  rerender(<GuestLinkButton formId="f" />);
  expect(container).toBeEmptyDOMElement();
});

test("링크를 만들고, 보관 기간과 목적을 바꾸고, 끈다", async () => {
  as("teacher", true);
  mockApi.RGuestLink.mockResolvedValue({ link: null, leftOut: ["첨부"] });
  mockApi.UGuestLink.mockResolvedValue({ link, leftOut: ["첨부"] });
  mockApi.DGuestLink.mockResolvedValue({ link: null, leftOut: ["첨부"] });
  render(<GuestLinkButton formId="f" />);
  await press("계정 없이 받기");
  expect(screen.getByText("밖에서는 보이지 않는 문항: 첨부")).toBeInTheDocument();
  await press("링크 만들기");
  expect(screen.getByRole("textbox", { name: "주소" })).toHaveValue(`${window.location.origin}/apply/a/secret`);
  await act(async () => {
    fireEvent.change(screen.getByRole("combobox", { name: "보관 기간" }), { target: { value: "12" } });
  });
  expect(mockApi.UGuestLink).toHaveBeenLastCalledWith("f", { keepMonths: 12 });
  const purpose = screen.getByRole("textbox", { name: "수집 목적" });
  await act(async () => {
    fireEvent.change(purpose, { target: { value: " 좌석 준비 " } });
    fireEvent.blur(purpose);
  });
  expect(mockApi.UGuestLink).toHaveBeenLastCalledWith("f", { purpose: "좌석 준비" });
  await press("끄기");
  expect(mockApi.DGuestLink).toHaveBeenCalledWith("f");
  expect(screen.getByRole("button", { name: "링크 만들기" })).toBeInTheDocument();
});
