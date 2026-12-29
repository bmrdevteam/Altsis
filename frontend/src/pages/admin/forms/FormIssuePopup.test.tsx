/** 발급 설정 저장: 공개(열람 권한)는 바뀐 역할만, 인쇄는 발급 설정에 담는다. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import FormIssuePopup from "./FormIssuePopup";

const mockIssue = jest.fn(async () => ({}));
const mockPermission = jest.fn(async () => ({ form: {} }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: { school: "s" } }) }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({ UserAPI: { RUsers: async () => ({ users: [] }) }, FormAPI: { UFormPermission: mockPermission } }),
}));
jest.mock("hooks/useDocIssueAPI", () => ({ __esModule: true, default: () => ({ UFormIssue: mockIssue }) }));

const open = async () => {
  const close = jest.fn();
  render(<FormIssuePopup form={{ _id: "f1", title: "성적표", permissionView: { teacher: true, student: true } }} setState={close} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "학생" }).getAttribute("aria-pressed")).toBe("true"));
  return close;
};

beforeEach(() => {
  mockIssue.mockClear();
  mockPermission.mockClear();
});

test("학부모를 열고 인쇄를 끄면 저장할 때 함께 간다", async () => {
  const close = await open();
  fireEvent.click(screen.getByRole("button", { name: "학부모" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "학생·학부모 인쇄" }));
  expect(mockPermission).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(close).toHaveBeenCalledWith(false));
  expect(mockIssue).toHaveBeenCalledWith("f1", expect.objectContaining({ print: false, view: "live" }));
  expect(mockPermission).toHaveBeenCalledWith({ params: { _id: "f1" }, data: { parent: true } });
});

test("공개를 바꾸지 않았으면 열람 권한은 건드리지 않는다", async () => {
  const close = await open();
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(close).toHaveBeenCalledWith(false));
  expect(mockPermission).not.toHaveBeenCalled();
});
