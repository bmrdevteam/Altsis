/** 왼쪽 아래 이름 밑의 등급은 사용자 표와 같이 지금 학교에서의 것이다 */
import { render, screen } from "@testing-library/react";
import { NavProfile } from "./sidebar.components";

let mockSchool = "s1";
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: {
      _id: "u1", academyId: "alpha", auth: "member", userName: "김교사",
      schools: [{ school: "s1", schoolAuth: "manager" }, { school: "s2", schoolAuth: "member" }],
    },
    currentSchool: { _id: mockSchool },
  }),
}));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({ UserAPI: {} }) }));

test.each([["s1", "매니저"], ["s2", "멤버"]])("%s에서는 %s", (school, level) => {
  mockSchool = school;
  render(<NavProfile />);
  expect(screen.getByText(level)).toBeInTheDocument();
});
