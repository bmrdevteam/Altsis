/** 「이 학교 관리자」 스위치와 소속 「삭제」: 묻고 저장하고, 그만두면 그대로다. */
import "i18n";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Schools from "./Schools";

const mockAPI = { UserAPI: { UUserSchool: jest.fn(), DUserSchool: jest.fn() }, SchoolAPI: { RSchools: jest.fn() } };
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => mockAPI, ALERT_ERROR: jest.fn() }));

const user = { _id: "u1", userName: "한지우", auth: "member", schools: [{ school: "s1", schoolId: "sun", schoolName: "햇살중", schoolAuth: "member" }] };
const managerSwitch = () => screen.getByRole("switch", { name: "햇살중 이 학교 관리자" });
const setUser = jest.fn();

beforeEach(async () => {
  jest.clearAllMocks();
  (globalThis as any).SUCCESS_MESSAGE = "저장했습니다";
  window.alert = jest.fn();
  mockAPI.SchoolAPI.RSchools.mockResolvedValue({ schools: [] });
  render(<Schools user={user} setUser={setUser} />);
  await waitFor(() => expect(mockAPI.SchoolAPI.RSchools).toHaveBeenCalled());
});

test("묻는 창에서 그만두면 저장하지 않고 스위치도 켜지지 않는다", () => {
  window.confirm = jest.fn(() => false);
  fireEvent.click(managerSwitch());
  expect(window.confirm).toHaveBeenCalledWith("한지우에게 「햇살중」 관리자 권한을 줄까요?");
  expect(mockAPI.UserAPI.UUserSchool).not.toHaveBeenCalled();
  expect(managerSwitch()).not.toBeChecked();
});

test("확인하면 저장하고 알린다", async () => {
  window.confirm = jest.fn(() => true);
  const schools = [{ ...user.schools[0], schoolAuth: "manager" }];
  mockAPI.UserAPI.UUserSchool.mockResolvedValue({ schools });
  fireEvent.click(managerSwitch());
  await waitFor(() => expect(setUser).toHaveBeenCalledWith({ ...user, schools }));
  expect(mockAPI.UserAPI.UUserSchool).toHaveBeenCalledWith({ params: { uid: "u1" }, data: { sid: "s1", schoolAuth: "manager" } });
  expect(window.alert).toHaveBeenCalledWith("저장했습니다");
});

test("소속은 묻고 나서 뺀다", async () => {
  const remove = screen.getByRole("button", { name: /삭제/ });
  window.confirm = jest.fn(() => false);
  fireEvent.click(remove);
  expect(window.confirm).toHaveBeenCalledWith("한지우의 「햇살중」 소속을 뺄까요?");
  expect(mockAPI.UserAPI.DUserSchool).not.toHaveBeenCalled();

  window.confirm = jest.fn(() => true);
  mockAPI.UserAPI.DUserSchool.mockResolvedValue({ schools: user.schools });
  fireEvent.click(remove);
  await waitFor(() => expect(setUser).toHaveBeenCalled());
  expect(mockAPI.UserAPI.DUserSchool).toHaveBeenCalledWith({ params: { uid: "u1" }, query: { sid: "s1" } });
});

test("학교 관리자면 권한도 함께 빠진다고 묻는다", () => {
  cleanup();
  render(<Schools user={{ ...user, schools: [{ ...user.schools[0], schoolAuth: "manager" }] }} setUser={setUser} />);
  window.confirm = jest.fn(() => false);
  fireEvent.click(screen.getByRole("button", { name: /삭제/ }));
  expect(window.confirm).toHaveBeenCalledWith("한지우의 「햇살중」 소속과 관리자 권한을 뺄까요?");
});
