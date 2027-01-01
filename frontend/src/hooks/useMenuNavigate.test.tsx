/** 메뉴로 옮긴 뒤 「뒤로」를 누르면 바로 앞 화면이 나온다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import NavigationLinks from "components/navigationLinks/NavigationLinks";
import { NavLink, SubLink } from "layout/sidebar/sidebar.components";
import Archive from "pages/archive/Index";
import ArchiveViewer from "pages/archiveViewer/Index";

const mockForms = [{ label: "생활 기록", authTeacher: "viewAndEdit", authStudent: "view" }];
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: { _id: "u1", academyId: "alpha", auth: "member" },
    currentSchool: { _id: "s1", schoolId: "moon", formArchive: mockForms },
  }),
}));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({}), ALERT_ERROR: jest.fn() }));
jest.mock("hooks/useApi", () => ({ __esModule: true, default: () => ({}) }));

const Menu = () => (
  <>
    <NavLink path="/boards" type="default">보드</NavLink>
    <SubLink path="/archive">기록</SubLink>
    <SubLink path="/myarchive">내 기록</SubLink>
    <NavigationLinks />
  </>
);
const page = (path: string, element: JSX.Element) => ({ path: `/alpha/moon/${path}`, element: <><Menu />{element}</> });
const open = () => {
  const router = createMemoryRouter(
    [page("home", <p>홈</p>), page("boards", <p>보드 화면</p>), page("boards/:id", <p>보드 하나</p>), page("archive", <Archive />), page("archive/:pid", <p>기록 화면</p>), page("myarchive", <ArchiveViewer />), page("myarchive/:pid", <p>내 기록 화면</p>)],
    { initialEntries: ["/alpha/moon/home"] },
  );
  render(<RouterProvider router={router} />);
  const back = () => act(async () => void router.navigate(-1));
  return { router, back, here: () => decodeURI(router.state.location.pathname).replace("/alpha/moon/", "") };
};
const press = (name: string) => act(async () => void fireEvent.click(screen.getByText(name)));

test("메뉴로 옮겨도 앞 화면이 방문 기록에 남는다", async () => {
  const { back, here } = open();
  await press("보드");
  expect(here()).toBe("boards");
  await back();
  expect(here()).toBe("home");
});

test.each([["기록", "archive"], ["내 기록", "myarchive"]])("「%s」은 첫 항목을 열고, 「뒤로」는 제자리로 돌아오지 않는다", async (name, path) => {
  const { back, here } = open();
  await press("보드");
  await press(name);
  expect(here()).toBe(`${path}/생활 기록`);
  await back();
  expect(here()).toBe("boards");
});

test("보고 있는 화면의 메뉴를 다시 눌러도 같은 칸이 쌓이지 않는다", async () => {
  const { back, here } = open();
  await press("보드");
  await press("보드");
  await press("boards");
  await back();
  expect(here()).toBe("home");
});

test("위쪽 주소 줄로 옮겨도 「뒤로」로 돌아온다", async () => {
  const { router, back, here } = open();
  await act(async () => void router.navigate("/alpha/moon/boards/b1"));
  await press("boards");
  expect(here()).toBe("boards");
  await back();
  expect(here()).toBe("boards/b1");
});
