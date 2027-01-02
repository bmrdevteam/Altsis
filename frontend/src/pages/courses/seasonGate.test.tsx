/**
 * 수업 화면이 학기를 기다리는 규칙(utils/seasonStatus): 학기가 늦게 와도 열리고,
 * 등록한 학기가 없는 사람도 끝없이 기다리지 않는다. 남의 수강 링크는 담당 화면으로 간다.
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import Course from "./Index";
import CreatedPid from "./tab/Created/Index";
import EnrolledPid from "./tab/Enrolled/Index";
import MentoringPid from "./tab/Mentoring/Index";
import EditPid from "./view/Edit/Index";
import Classrooms from "pages/dev/Classrooms";

const season = { _id: "t1", subjects: { label: ["교과"], data: [] }, classrooms: ["온실"], formEvaluation: [], formSyllabus: { data: [] } };
const syllabus = {
  _id: "c1", season: "t1", school: "s1", classTitle: "텃밭과 생태", subject: ["과학"], time: [], point: 1, limit: 20, classroom: "온실",
  user: "tea", userId: "tea", userName: "이서준", teachers: [{ _id: "tea", userId: "tea", userName: "이서준", confirmed: true }],
};
let mockEnrollment: any;
let mockAuth: any;
const mockSyllabus = jest.fn();
const mockSeason = jest.fn();
const noCourses = { enrollments: [], syllabuses: [] };
let mockCourses: Promise<typeof noCourses>;

jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ theme: "light", currentTheme: "light" }) }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({
    SyllabusAPI: { RSyllabus: mockSyllabus, RSyllabuses: () => mockCourses },
    SeasonAPI: { RSeason: mockSeason },
    EnrollmentAPI: {
      REnrollment: async () => ({ enrollment: mockEnrollment }),
      REnrollments: async () => ({ enrollments: [] }),
      REnrollmentsWithEvaluation: async () => ({ enrollments: [] }),
    },
  }),
}));
jest.mock("hooks/useRegisterAlterSyllabusView", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useRegisterAlterSyllabus", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useRegisterAlterSnapshot", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useRegisterAlterEvaluation", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useRegisterAlterCourseList", () => ({ __esModule: true, default: () => undefined }));
jest.mock("editor/EditorParser", () => ({ __esModule: true, default: () => null }));
jest.mock("components/drive/attach/DriveAttach", () => ({ __esModule: true, default: () => null }));
jest.mock("components/drive/useDriveEnabled", () => ({ __esModule: true, default: () => false }));
jest.mock("./tab/courseBoardTabs", () => ({ courseBoardTabs: () => [] }));
jest.mock("pages/boards/popup/BoardManage", () => ({ __esModule: true, default: () => null }));
jest.mock("pages/boards/popup/BoardDuplicateFlow", () => ({ __esModule: true, default: () => null }));
jest.mock("./tab/Mentoring/useSyllabusAltBoard", () => ({ __esModule: true, default: () => ({}) }));
jest.mock("pages/boards/altBoard/useAltBoardBadges", () => ({
  __esModule: true,
  default: () => ({ badges: {}, markChatRead: () => undefined, refresh: () => undefined }),
}));
jest.mock("./useCourseTodos", () => ({ useCourseTodos: () => ({ items: [], evaluationBySyllabusId: {}, refresh: () => undefined }) }));

const school = { _id: "s1", boardEnabled: false };
const teacher = { _id: "tea", userId: "tea", auth: "member", schools: [] };
const student = { _id: "stu", userId: "stu", auth: "member", schools: [] };
const manager = { _id: "mgr", userId: "mgr", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const registration = (role: string) => ({ _id: "r1", season: "t1", role });

const Where = () => {
  const { pathname, hash } = useLocation();
  return <output data-testid="where">{pathname + decodeURIComponent(hash)}</output>;
};
const where = () => screen.getByTestId("where").textContent;
const tree = (path: string) => (
  <MemoryRouter initialEntries={[path]}>
    <Where />
    <Routes>
      <Route path="/" element={<p>첫 화면</p>} />
      <Route path="/courses" element={<Course />} />
      <Route path="/courses/list" element={<p>전체 목록</p>} />
      <Route path="/courses/classrooms" element={<Classrooms />} />
      <Route path="/courses/edit/:pid" element={<EditPid />} />
      <Route path="/courses/created/:pid" element={<CreatedPid />} />
      <Route path="/courses/enrolled/:pid" element={<EnrolledPid />} />
      <Route path="/courses/mentoring/:pid" element={<MentoringPid />} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => {
  localStorage.clear();
  window.alert = jest.fn();
  mockSyllabus.mockReset().mockResolvedValue({ syllabus });
  mockSeason.mockReset().mockResolvedValue({ season });
  mockEnrollment = { _id: "e1", syllabus: "c1" };
  mockCourses = Promise.resolve(noCourses);
});

test("수업 수정: 학기가 늦게 와도 열린다", async () => {
  mockAuth = { currentUser: teacher, currentSchool: school, currentRegistration: registration("teacher") };
  const view = render(tree("/courses/edit/c1"));
  expect(mockSyllabus).not.toHaveBeenCalled();
  mockAuth = { ...mockAuth, currentSeason: season };
  view.rerender(tree("/courses/edit/c1"));
  expect(await screen.findByDisplayValue("텃밭과 생태")).toBeInTheDocument();
});

test("수업 수정: 고칠 수 없는 사람에게는 수정 칸을 그리지 않고 목록으로 보낸다", async () => {
  mockAuth = { currentUser: student, currentSchool: school, currentRegistration: registration("student"), currentSeason: season };
  render(tree("/courses/edit/c1"));
  await waitFor(() => expect(where()).toBe("/courses#created"));
  expect(screen.queryByDisplayValue("텃밭과 생태")).toBeNull();
});

test.each(["/courses/mentoring/c1", "/courses/created/c1", "/courses/enrolled/e1", "/courses/edit/c1"])(
  "학기 등록이 없는 학교 관리자가 %s를 열면 수업의 학기로 담당 화면이 보인다",
  async (path) => {
    mockAuth = { currentUser: manager, currentSchool: school };
    render(tree(path));
    expect((await screen.findAllByText("텃밭과 생태")).length).toBeGreaterThan(0);
    expect(where()).toMatch(/^\/courses\/mentoring\/c1/);
    expect(mockSeason).toHaveBeenCalledWith({ params: { _id: "t1" } });
  }
);

test("담당 교사가 학생의 수강 링크를 열면 보던 탭 그대로 담당 화면으로 간다", async () => {
  mockAuth = { currentUser: teacher, currentSchool: school, currentRegistration: registration("teacher"), currentSeason: season };
  render(tree("/courses/enrolled/e1#users"));
  await waitFor(() => expect(where()).toBe("/courses/mentoring/c1#users"));
});

test("학생 본인은 수강 화면을 본다", async () => {
  mockEnrollment = { ...syllabus, _id: "e1", syllabus: "c1", student: "stu" };
  mockAuth = { currentUser: student, currentSchool: school, currentRegistration: registration("student"), currentSeason: season };
  render(tree("/courses/enrolled/e1"));
  expect((await screen.findAllByText("텃밭과 생태")).length).toBeGreaterThan(0);
  expect(where()).toMatch(/^\/courses\/enrolled\/e1/);
});

test("시간표 양식이 없는 학기에도 수업 목록이 보이고, 시간표 탭만 없다", async () => {
  mockAuth = { currentUser: teacher, currentSchool: school, currentRegistration: registration("teacher"), currentSeason: season };
  render(tree("/courses"));
  // 교사는 비어 있기 쉬운 「수강 현황」이 아니라 담당 수업부터 본다
  await waitFor(() => expect(where()).toBe("/courses#mentoring"));
  expect(screen.getByRole("tab", { name: "담당 수업" })).toBeInTheDocument();
  expect(screen.queryByText("시간표")).toBeNull();
});

test("시간표 양식이 없는 학기의 학생은 수강 현황부터 본다", async () => {
  mockAuth = { currentUser: teacher, currentSchool: school, currentRegistration: registration("student"), currentSeason: season };
  render(tree("/courses"));
  await waitFor(() => expect(where()).toBe("/courses#enrolled"));
});

test("수업 목록을 읽는 동안에는 빈 목록을 보이지 않는다", async () => {
  let answer: (courses: typeof noCourses) => void = () => {};
  mockCourses = new Promise((resolve) => (answer = resolve));
  mockAuth = { currentUser: teacher, currentSchool: school, currentRegistration: registration("teacher"), currentSeason: season };
  render(tree("/courses"));
  expect(screen.queryByText("담당 수업")).toBeNull();
  await act(async () => answer(noCourses));
  expect(screen.getByRole("tab", { name: "담당 수업" })).toBeInTheDocument();
});

test("강의실 현황: 등록한 학기가 없으면 첫 화면으로 보낸다", async () => {
  mockAuth = { currentUser: manager, currentSchool: school };
  render(tree("/courses/classrooms"));
  expect(await screen.findByText("첫 화면")).toBeInTheDocument();
  expect(window.alert).toHaveBeenCalledTimes(1);
});

describe("학부모", () => {
  const parent = { _id: "mom", userId: "mom", auth: "member", schools: [], isParent: true };
  const asParent = { currentUser: parent, currentSchool: school, currentRegistration: registration("parent"), currentSeason: season };

  test("내 수업 화면 대신 전체 목록이 열린다", async () => {
    mockAuth = asParent;
    render(tree("/courses#created"));
    expect(await screen.findByText("전체 목록")).toBeInTheDocument();
    expect(where()).toBe("/courses/list");
  });

  test("담당 명단에 이름이 남은 수업도 계획서만 보이고, 인원은 수업에 적힌 수다", async () => {
    const mine = { _id: "mom", userId: "mom", userName: "김보호", confirmed: true };
    mockSyllabus.mockResolvedValue({ syllabus: { ...syllabus, user: "mom", teachers: [mine], count: 7 } });
    const tabs = () => screen.getAllByRole("tab").map((tab) => tab.textContent);
    mockAuth = asParent;
    const view = render(tree("/courses/mentoring/c1"));
    expect(await screen.findByText("7/20")).toBeInTheDocument();
    expect(tabs()).toEqual(["계획서"]);
    view.unmount();

    mockAuth = { ...asParent, currentUser: { ...parent, isParent: false }, currentRegistration: registration("teacher") };
    render(tree("/courses/mentoring/c1"));
    await waitFor(() => expect(tabs()).toEqual(["계획서", "사용자", "평가"]));
  });

  test("전에 들은 수업의 수강 화면에는 「사용자」가 없다", async () => {
    mockEnrollment = { ...syllabus, _id: "e1", syllabus: "c1", student: "mom" };
    mockAuth = asParent;
    render(tree("/courses/enrolled/e1"));
    expect((await screen.findAllByText("텃밭과 생태")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("tab", { name: "사용자" })).toBeNull();
    expect(screen.getByRole("tab", { name: "평가" })).toBeInTheDocument();
  });
});
