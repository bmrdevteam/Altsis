/** 관리 화면의 메뉴는 PC와 휴대폰 어디에서나 항목마다 아이콘과 색이 있다(#3386에서 휴대폰 첫 화면이 빠졌다) */
import { cleanup, render, screen, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { ReactNode } from "react";
import LinkMenu from "./LinkMenu";
import SideMenu from "./SideMenu";
import { ACADEMY_PAGES, MenuPage, OWNER_PAGES } from "./menuPages";

jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { academyId: "a" } }) }));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "" }));
let mockNarrow = false;
jest.mock("hooks/useNarrow", () => ({ __esModule: true, default: () => mockNarrow }));

const show = (element: ReactNode) =>
  render(<RouterProvider router={createMemoryRouter([{ path: "*", element }], { initialEntries: ["/start"] })} />);

/** 아이콘 칸의 색. 회색은 색 이름이 붙지 않는다 */
const toneOf = (name: string) => {
  const icon = within(screen.getByRole("button", { name })).getByText((_, el) => el?.getAttribute("aria-hidden") === "true" && el.tagName === "SPAN");
  expect(icon.querySelector("svg")).not.toBeNull();
  return icon.className.split(/\s+/).filter((c) => !["icon", "small", ""].includes(c))[0] ?? "gray";
};

const pagesOf = (pages: Record<string, MenuPage>) =>
  Object.entries(pages).map(([key, page]) => ({ key, label: `name-${key}`, ...page }));

describe.each([
  ["소유자", pagesOf(OWNER_PAGES)],
  ["관리자", pagesOf(ACADEMY_PAGES)],
])("%s의 첫 화면", (_, items) => {
  test.each([false, true])("휴대폰 %s: 항목마다 정한 색의 아이콘이 있다", (narrow) => {
    mockNarrow = narrow;
    show(<LinkMenu label="menu" items={items} current={items[0].key}>list</LinkMenu>);
    // 휴대폰은 첫 항목이 지금 보는 목록이라 단추가 없다
    items.slice(narrow ? 1 : 0).forEach((item) => expect(toneOf(item.label)).toBe(item.tone));
    cleanup();
  });

  test("한 메뉴 안에서 색이 겹치지 않는다", () => {
    expect(new Set(items.map((item) => item.tone)).size).toBe(items.length);
  });
});

test.each([false, true])("학교 안의 메뉴도 휴대폰 %s에서 같은 색이다", (narrow) => {
  mockNarrow = narrow;
  show(
    <SideMenu
      title="Haessal"
      groups={[{ key: "g", label: "g", items: [
        { key: "a", label: "Seasons", icon: "eventCalendar", tone: "blue", element: null },
        { key: "b", label: "Users", icon: "users", tone: "teal", element: null },
      ] }]}
    />
  );
  expect([toneOf("Seasons"), toneOf("Users")]).toEqual(["blue", "teal"]);
});
