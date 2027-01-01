/** 내 기록(/myArchive): 학부모 전용 계정에는 본인 기록이 없다. */
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ArchiveField from "./Pid";

let mockAuth: any;
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("./tab/ArrayView", () => ({ __esModule: true, default: () => <p>기록 표</p> }));
jest.mock("./tab/ObjectView", () => ({ __esModule: true, default: () => null }));

const open = (role: string, isParent = false) => {
  window.alert = jest.fn();
  mockAuth = {
    currentUser: { _id: "u1", auth: "member", isParent },
    currentRegistration: { _id: "r1", role },
    currentSchool: { formArchive: [{ label: "독서", dataType: "array", authStudent: "viewAndEdit" }] },
  };
  render(
    <MemoryRouter initialEntries={["/myArchive/독서"]}>
      <Routes>
        <Route path="/" element={<p>첫 화면</p>} />
        <Route path="/myArchive/:pid" element={<ArchiveField />} />
      </Routes>
    </MemoryRouter>
  );
};

test.each(["student", "teacher"])("%s는 자기 기록을 연다", async (role) => {
  open(role);
  expect(await screen.findByText("기록 표")).toBeInTheDocument();
});

test("학부모 전용 계정은 까닭을 보고 첫 화면으로 간다", async () => {
  open("parent", true);
  expect(await screen.findByText("첫 화면")).toBeInTheDocument();
  expect(window.alert).toHaveBeenCalledTimes(1);
});
