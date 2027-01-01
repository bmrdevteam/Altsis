import { act, render, screen } from "@testing-library/react";
import GoalsSidebarWidget from "./GoalsSidebarWidget";

let mockGoals: Promise<unknown>;
const mockEmpty = { enrollments: [], syllabuses: [] };
const mockAuth = {
  currentUser: { _id: "u1", auth: "member", schools: [] },
  currentSchool: { _id: "s1", goalsEnabled: true },
  currentSeason: { _id: "t1", formEvaluation: [] },
  currentRegistration: { season: "t1", role: "student" },
};
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({
    GoalAPI: { RGoalMe: () => mockGoals },
    SyllabusAPI: { RSyllabuses: async () => mockEmpty },
    EnrollmentAPI: { REnrollmentsWithEvaluation: async () => mockEmpty },
  }),
}));

test("읽는 동안에는 「표시할 항목이 없습니다」라고 하지 않고, 다 읽은 뒤에만 알린다", async () => {
  let answer: (value: unknown) => void = () => {};
  mockGoals = new Promise((resolve) => (answer = resolve));
  render(<GoalsSidebarWidget open />);
  expect(screen.getByText("목표")).toBeTruthy();
  expect(screen.queryByText("표시할 항목이 없습니다.")).toBeNull();
  expect(screen.queryByText("0")).toBeNull();

  const hidden = { enrolled: false, archive: false, board: false };
  await act(async () => answer({ display: hidden }));
  expect(await screen.findByText("표시할 항목이 없습니다.")).toBeTruthy();
});

test("접은 메뉴의 단추는 남은 수만이 아니라 「목표」라고 불린다", async () => {
  mockGoals = Promise.resolve({ display: { enrolled: false, archive: false }, board: { items: [], current: 0, total: 5 } });
  render(<GoalsSidebarWidget open={false} />);
  expect(await screen.findByRole("button", { name: /^목표/ })).toBeTruthy();
});
