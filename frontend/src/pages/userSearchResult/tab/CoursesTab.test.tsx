import { fireEvent, render, screen } from "@testing-library/react";
import CoursesTab from "./CoursesTab";

jest.mock("i18n", () => ({ __esModule: true, default: { t: (key: string) => key } }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSeason: { formTimetable: {} } }) }));
jest.mock("editor/EditorParser", () => ({
  __esModule: true,
  default: ({ idTimetable, onClickCourse }: any) => <button onClick={() => onClickCourse(idTimetable["월1"])}>시간표 칸</button>,
}));
jest.mock("pages/courses/view/ViewPopup", () => ({
  __esModule: true,
  default: ({ course, setPopupActive }: any) => <button onClick={() => setPopupActive(false)}>{`강의계획서 ${course}`}</button>,
}));
jest.mock("pages/courses/table/CourseTable", () => ({ __esModule: true, default: () => null }));
jest.mock("pages/courses/EnrollFilterBar", () => ({ __esModule: true, default: () => null }));
jest.mock("pages/courses/useCourseListFilter", () => ({ useCourseListFilter: () => ({}) }));

test("시간표의 수업을 누르면 그 자리에서 강의계획서가 열리고 닫힌다", () => {
  const course = { _id: "course-1", classTitle: "수업", classroom: "교실", time: [{ label: "월1" }] };
  render(<CoursesTab user={{}} view="timeTable" enrolledCourseList={[course]} createdCourseList={[]} mentoringCourseList={[]} />);
  expect(screen.queryByText("강의계획서 course-1")).toBeNull();
  fireEvent.click(screen.getByText("시간표 칸"));
  fireEvent.click(screen.getByText("강의계획서 course-1"));
  expect(screen.queryByText("강의계획서 course-1")).toBeNull();
});
