import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GuideToc from "./GuideToc";

let mockFolded = true;
jest.mock("hooks/useMediaQuery", () => ({ __esModule: true, default: () => mockFolded }));

const toc = [
  { title: "사용자 가이드", key: "user-guide/README.md", items: [{ title: "출석부", key: "user-guide/attendance.md" }] },
  { title: "관리자 가이드", key: "admin-guide/README.md", items: [{ title: "학교 관리", key: "admin-guide/school.md" }] },
];

const onPick = jest.fn();
const at = (docKey: string, inApp = false) => (
  <MemoryRouter>
    <GuideToc inApp={inApp} toc={toc} docKey={docKey} onPick={onPick} />
  </MemoryRouter>
);
const button = (name: string) => screen.queryByRole("button", { name });
const press = (name: string) => fireEvent.click(button(name)!);

beforeEach(() => {
  mockFolded = true;
  onPick.mockClear();
});

test("휴대폰에서는 접혀 있고, 누르면 읽던 가이드가 펴진다", () => {
  render(at("admin-guide/school.md"));
  expect(button("관리자 가이드")).toBeNull();
  press("목차");
  expect(button("학교 관리")).toBeInTheDocument();
  expect(button("출석부")).toBeNull();
});

test("가이드 이름을 누르면 옮겨 가지 않고 그 가이드만 펴진다", () => {
  render(at("admin-guide/school.md"));
  press("목차");
  press("사용자 가이드");
  expect(onPick).not.toHaveBeenCalled();
  expect(button("출석부")).toBeInTheDocument();
  expect(button("학교 관리")).toBeNull();
});

test("문서를 고르면 접힌다", () => {
  render(at("user-guide/attendance.md"));
  press("목차");
  press("출석부");
  expect(onPick).toHaveBeenCalledWith("user-guide/attendance.md");
  expect(button("출석부")).toBeNull();
});

test("뒤로 가기로 문서가 바뀌어도 접힌다", () => {
  const { rerender } = render(at("user-guide/attendance.md"));
  press("목차");
  rerender(at("admin-guide/school.md"));
  expect(button("관리자 가이드")).toBeNull();
});

test("Esc로 접으면 「목차」로 돌아온다", () => {
  render(at("user-guide/attendance.md"));
  press("목차");
  fireEvent.keyDown(button("출석부")!, { key: "Escape" });
  expect(button("출석부")).toBeNull();
  expect(button("목차")).toHaveFocus();
});

test("넓은 화면에서는 모두 펼쳐 두고, 가이드 이름은 그 가이드의 첫 문서를 연다", () => {
  mockFolded = false;
  render(at("user-guide/attendance.md"));
  expect(button("목차")).toBeNull();
  expect(button("출석부")).toBeInTheDocument();
  press("관리자 가이드");
  expect(onPick).toHaveBeenCalledWith("admin-guide/README.md");
});

test("앱 안에서는 Altsis 페이지를 새 창으로 연다. 로그인하기 전에는 그 자리에서 연다", () => {
  const { rerender } = render(at("INDEX.md", true));
  const link = () => screen.getByRole("link", { name: "Altsis 페이지" });
  expect(link()).toHaveAttribute("href", "/guide");
  expect(link()).toHaveAttribute("target", "_blank");
  rerender(at("INDEX.md"));
  expect(link()).not.toHaveAttribute("target");
});
