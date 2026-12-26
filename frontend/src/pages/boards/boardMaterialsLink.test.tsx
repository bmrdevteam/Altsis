import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { courseBoardTabs } from "pages/courses/tab/courseBoardTabs";
import { TBoard } from "types/board";
import { BoardMaterialsMenuItem, useBoardMaterialsRedirect } from "./boardMaterialsLink";

const mockNavigate = jest.fn();
let mockDrive = false;
jest.mock("contexts/authContext", () => {
  const auth = () => ({ currentSchool: { academyFeatures: { driveEnabled: mockDrive } } });
  return { useAuth: auth, useAuthMaybe: auth };
});
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => mockNavigate }));
jest.mock("components/drive/BoardDrive", () => () => null);
jest.mock("pages/boards/altBoard/AltBoardView", () => () => null);

const Probe = () => <p>{String(useBoardMaterialsRedirect("b1"))}</p>;
const show = (driveEnabled: boolean) => {
  mockDrive = driveEnabled;
  render(
    <MemoryRouter initialEntries={["/boards/b1#자료"]}>
      <Probe />
      <BoardMaterialsMenuItem boardId="b1" onPick={jest.fn()} />
    </MemoryRouter>,
  );
};
afterEach(cleanup);

it("자료 드라이브가 꺼져 있으면 옛 자료 탭 주소를 보드 메인으로 넘긴다", () => {
  show(false);
  expect(screen.getByText("true")).toBeTruthy();
  expect(mockNavigate).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("menuitem").textContent).toBe("자료");
});

it("켜져 있으면 넘기지 않고, 메뉴는 받은 파일이 된다", () => {
  show(true);
  expect(screen.getByText("false")).toBeTruthy();
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(screen.getByRole("menuitem").textContent).toBe("받은 파일");
});

it("수업의 보드 탭에는 켜져 있을 때만 자료가 있다", () => {
  const keys = (...on: [boolean, boolean?]) => courseBoardTabs({ _id: "b1" } as TBoard, ...on).map(({ key }) => key);
  expect(keys(true)).toEqual(["activities", "docs", "chat"]);
  expect(keys(false, true)).toEqual(["activities", "docs", "materials"]);
});
