import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import FormPermissionEditor, { FormPermission } from "./FormPermissionEditor";

const mockForms = { UFormPermission: jest.fn(), CFormPermissionException: jest.fn(), DFormPermissionException: jest.fn() };
const mockUsers = jest.fn();
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: { school: "s" } }) }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({ FormAPI: mockForms, UserAPI: { RUsers: mockUsers } }),
}));

const KIM = { user: "u1", userId: "kim", userName: "김교사", isAllowed: true };
const start: FormPermission = { teacher: true, student: false, exceptions: [] };
const saved = (permissionView: FormPermission) => ({ form: { permissionView } });

const Editor = ({ first }: { first: FormPermission }) => {
  const [value, setValue] = useState(first);
  return <FormPermissionEditor formId="f" value={value} onSaved={setValue} />;
};

beforeEach(() => {
  mockUsers.mockResolvedValue({ users: [{ _id: "u1", userId: "kim", userName: "김교사" }] });
});

test("역할을 누르면 그 역할만 저장한다", async () => {
  mockForms.UFormPermission.mockResolvedValue(saved({ ...start, student: true }));
  render(<Editor first={start} />);
  fireEvent.click(screen.getByRole("button", { name: "학생" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "학생" })).toHaveAttribute("aria-pressed", "true"));
  expect(mockForms.UFormPermission).toHaveBeenCalledWith({ params: { _id: "f" }, data: { student: true } });
});

test("예외 사용자를 넣고, 차단으로 바꾸고, 지운다", async () => {
  mockForms.CFormPermissionException.mockImplementation(async ({ data }) => saved({ ...start, exceptions: [data] }));
  mockForms.DFormPermissionException.mockResolvedValue(saved(start));
  render(<Editor first={start} />);
  fireEvent.focus(screen.getByPlaceholderText("사용자 검색"));
  fireEvent.mouseDown(await screen.findByText("김교사 / kim"));
  const allowed = await screen.findByRole("button", { name: "허용" });
  expect(mockForms.CFormPermissionException).toHaveBeenLastCalledWith({ params: { _id: "f" }, data: KIM });
  expect(allowed.className).toMatch(/allowed/);
  fireEvent.click(allowed);
  const denied = await screen.findByRole("button", { name: "차단" });
  expect(mockForms.CFormPermissionException).toHaveBeenLastCalledWith({ params: { _id: "f" }, data: { ...KIM, isAllowed: false } });
  expect(denied.className).toMatch(/denied/);
  fireEvent.click(screen.getByRole("button", { name: "삭제" }));
  expect(await screen.findByText("예외 사용자가 없습니다.")).toBeInTheDocument();
  expect(mockForms.DFormPermissionException).toHaveBeenCalledWith({ params: { _id: "f" }, query: { userId: "kim" } });
});
