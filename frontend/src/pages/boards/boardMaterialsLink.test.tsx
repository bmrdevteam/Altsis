import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { courseBoardTabs } from "pages/courses/tab/courseBoardTabs";
import { TBoard } from "types/board";
import { BoardMaterialsMenuItem } from "./boardMaterialsLink";

const mockNavigate = jest.fn();
let mockDrive = false;
jest.mock("contexts/authContext", () => {
  const auth = () => ({ currentSchool: { academyFeatures: { driveEnabled: mockDrive } } });
  return { useAuth: auth, useAuthMaybe: auth };
});
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => mockNavigate }));
jest.mock("components/drive/BoardDrive", () => () => null);
jest.mock("pages/boards/altBoard/AltBoardView", () => () => null);

const show = (driveEnabled: boolean) => {
  mockDrive = driveEnabled;
  render(<BoardMaterialsMenuItem boardId="b1" onPick={jest.fn()} />);
};
afterEach(cleanup);

it("드라이브를 켜지 않은 학원에는 메뉴가 없다", () => {
  show(false);
  expect(screen.queryByRole("menuitem")).toBeNull();
});

it("켠 학원에서는 드라이브 탭의 받은 파일을 이 보드로 좁혀 연다", () => {
  show(true);
  const item = screen.getByRole("menuitem", { name: "받은 파일" });
  fireEvent.click(item);
  expect(mockNavigate).toHaveBeenCalledWith("/boards?mBoard=b1#materials");
});

it("수업의 보드 탭에는 켜져 있을 때만 드라이브가 있다", () => {
  const keys = (...on: [boolean, boolean?]) => courseBoardTabs({ _id: "b1" } as TBoard, ...on).map(({ key }) => key);
  expect(keys(true)).toEqual(["activities", "docs", "chat"]);
  expect(keys(false, true)).toEqual(["activities", "docs", "materials"]);
});
