/** 기록의 「학생 선택」: 볼 수 있는 학생이 없으면 까닭을 말하고 「선택」을 끈다. */
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ArchiveField from "./Pid";

// 그릴 때마다 새 객체면 학기가 바뀐 줄 알고 끝없이 다시 읽는다
let mockAuth: object;
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
const as = (authTeacher: string, registrations: object[]) => {
  mockAuth = {
    currentUser: { _id: "tea", schools: [] },
    currentSchool: { _id: "s1", formArchive: [{ label: "상담 기록", dataType: "array", fields: [], authTeacher }] },
    currentRegistration: { role: "teacher" },
    currentSeason: { _id: "t1", registrations },
  };
};
jest.mock("./tab/ArrayView", () => ({ __esModule: true, default: () => null }));
jest.mock("./tab/ObjectView", () => ({ __esModule: true, default: () => null }));

const student = { _id: "r1", role: "student", userName: "김하늘", userId: "haneul", grade: "1", teacher: "other" };
const open = async () => {
  render(
    <MemoryRouter initialEntries={["/archive/상담 기록"]}>
      <Routes>
        <Route path="/archive/:pid" element={<ArchiveField />} />
      </Routes>
    </MemoryRouter>
  );
  fireEvent.click(await screen.findByRole("button", { name: "학생 선택" }));
};
const pick = () => screen.getByRole("button", { name: "선택" });

test("담당 학생만 보는 양식인데 담당 학생이 없다", async () => {
  as("viewMyStudents", [student]);
  await open();
  expect(screen.getByText("담당 학생이 없습니다.")).toBeInTheDocument();
  expect(pick()).toHaveAttribute("aria-disabled", "true");
});

test("모든 학생을 보는 양식이면 그렇게 말한다", async () => {
  as("viewStudents", []);
  await open();
  expect(screen.getByText("학생이 없습니다.")).toBeInTheDocument();
});

test("학생이 있으면 「선택」이 켜진다", async () => {
  as("viewStudents", [student]);
  await open();
  expect(screen.getByText("김하늘")).toBeInTheDocument();
  expect(pick()).not.toHaveAttribute("aria-disabled", "true");
});
