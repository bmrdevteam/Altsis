/** 「이 학교 관리자」 스위치: 권한이라 묻고 저장하고, 그만두면 스위치가 그대로다. */
import "i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Schools from "./Schools";

const mockAPI = { UserAPI: { UUserSchool: jest.fn() }, SchoolAPI: { RSchools: jest.fn() } };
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
