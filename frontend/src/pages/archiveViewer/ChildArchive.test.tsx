/** 자녀 기록은 학부모로 이어진 사람만 연다. 학기 명단에 다른 학생이 함께 와도 이름을 보이지 않는다. */
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ChildArchive from "./ChildArchive";

let mockAuth: any;
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("./tab/ArrayView", () => ({ __esModule: true, default: ({ registrationId }: any) => <p>기록 {registrationId}</p> }));
jest.mock("./tab/ObjectView", () => ({ __esModule: true, default: () => null }));

const child = (_id: string, userName: string, parent?: string) => ({
  _id, userName, role: "student", ...(parent ? { parents: [{ user: parent }] } : {}),
});
const roster = [child("r1", "김하늘", "mom"), child("r2", "김바다", "mom"), child("r3", "박도윤", "dad"), child("r4", "이서준")];

const open = (user: string, role: string | undefined, registrations = roster) => {
  mockAuth = {
    currentUser: { _id: user },
    currentRegistration: role && { season: "t1", role },
    currentSchool: { formArchive: [{ label: "출결", dataType: "array", authParent: "view" }] },
    currentSeason: role && { _id: "t1", registrations },
  };
  return render(
    <MemoryRouter initialEntries={["/childArchive/출결"]}>
      <Routes>
        <Route path="/childArchive/:pid" element={<ChildArchive />} />
      </Routes>
    </MemoryRouter>
  );
};

test("학부모는 자기 자녀만 고른다", () => {
  open("mom", "parent");
  expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["김하늘", "김바다"]);
  expect(screen.getByText("기록 r1")).toBeInTheDocument();
  fireEvent.click(screen.getByText("김바다"));
  expect(screen.getByText("기록 r2")).toBeInTheDocument();
});

test("교사이면서 학부모인 사람도 자기 자녀는 본다", () => {
  open("dad", "teacher");
  expect(screen.getByText("기록 r3")).toBeInTheDocument();
});

test.each([["teacher"], ["student"], [undefined]])("학부모가 아니면(%s) 학생 이름도 기록도 없다", (role) => {
  const { container } = open("other", role);
  expect(screen.queryAllByRole("button")).toEqual([]);
  expect(container.textContent).not.toMatch(/김하늘|박도윤|기록 r/);
  expect(screen.getByRole("status")).toBeInTheDocument();
});
