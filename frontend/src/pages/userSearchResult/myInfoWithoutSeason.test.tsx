/** 등록한 학기가 없는 사람이 제 화면을 주소로 열면 「찾지 못함」 대신 설정의 사용자 정보로 간다. */
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import UserSearchResult from "./Index";

const mockAuth = { currentUser: { _id: "u1", academyId: "alpha" }, currentSchool: { _id: "s1", schoolId: "dalbit" } };
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({}) }));
jest.mock("hooks/useRegisterAlterUserSearch", () => ({ __esModule: true, default: () => undefined }));
jest.mock("./tab/ScheduleTab", () => ({ __esModule: true, default: () => null }));
jest.mock("./tab/CoursesTab", () => ({ __esModule: true, default: () => null }));

const open = (uid: string) =>
  render(
    <MemoryRouter initialEntries={[`/alpha/dalbit/search/${uid}`]}>
      <Routes>
        <Route path="/alpha/dalbit/search/:uid" element={<UserSearchResult />} />
        <Route path="/alpha/dalbit/settings" element={<p>설정 화면</p>} />
      </Routes>
    </MemoryRouter>
  );

test("내 화면은 설정으로", () => {
  open("u1");
  expect(screen.getByText("설정 화면")).toBeInTheDocument();
});

test("다른 사람은 그대로", () => {
  open("u2");
  expect(screen.queryByText("설정 화면")).toBeNull();
});
