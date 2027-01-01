/** 학교 관리 「사용자」 탭: 표와 자세히 창의 등급·역할·상태가 같은 말로 보이는가 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import User from "./User";

const mockPerson = (over: object) => ({ auth: "member", email: "", tel: "", schoolLevel: "member", schools: [{ school: "s1", schoolAuth: "member" }], ...over });
const mockUsers = [
  mockPerson({ _id: "u1", userId: "manager1", userName: "김관리", schoolLevel: "manager", schools: [{ school: "s1", schoolAuth: "manager" }] }),
  mockPerson({ _id: "u2", userId: "left1", userName: "이퇴직", isActive: false }),
];
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({
    UserAPI: { RUsers: () => Promise.resolve({ users: mockUsers }) },
    RegistrationAPI: { RRegistrations: () => Promise.resolve({ registrations: [{ _id: "r1", year: "2026학년도", term: "1학기", role: "teacher", isActivated: true }] }) },
  }),
}));

jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "modern", theme: "light" }) }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { _id: "me" }, currentSchool: { _id: "s1" } }) }));

const open = async () => {
  render(<MemoryRouter><User schoolData={{ _id: "s1" }} /></MemoryRouter>);
  await screen.findAllByText("김관리");
};

test("쓰지 않는 계정은 「비활성」으로 보인다", async () => {
  await open();
  const row = screen.getByText("이퇴직").closest("tr") as HTMLElement;
  expect(within(row).getByText("비활성")).toBeInTheDocument();
  expect(within(screen.getByText("김관리").closest("tr") as HTMLElement).getByText("활성")).toBeInTheDocument();
});

test("자세히 창의 등급은 이 학교에서의 등급이고, 등록 정보의 역할은 화면 언어로 보인다", async () => {
  await open();
  fireEvent.click(within(screen.getByText("김관리").closest("tr") as HTMLElement).getByRole("button", { name: /자세히/ }));
  expect(await screen.findByDisplayValue("매니저")).toBeInTheDocument();
  fireEvent.click(screen.getByText("등록 정보"));
  expect(await screen.findByText("1학기")).toBeInTheDocument();
  expect(screen.getAllByText("선생님").length).toBeGreaterThan(0);
  expect(screen.queryByText("teacher")).toBeNull();
});
