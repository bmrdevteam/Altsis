/** 안내 문서: 앱에서 열면 앱 안에서, Altsis 페이지에서 열면 그 페이지 안에서 이어 읽는다. */
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import Guide from "./Index";

jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { auth: "admin" } }) }));
const mockSnapshot = jest.fn();
jest.mock("hooks/useRegisterAlterSnapshot", () => ({ __esModule: true, default: (option: { enabled: boolean }) => mockSnapshot(option.enabled) }));
jest.mock("components/markdown", () => ({
  MarkdownViewer: ({ content }: { content: string }) => (
    <>
      {Array.from(content.matchAll(/\[([^\]]+)\]\((\/guide[^)]*)\)/g), ([, name, href], i) => (
        <a key={i} href={href}>
          {name}
        </a>
      ))}
    </>
  ),
}));

const Where = () => {
  const { pathname, search, hash } = useLocation();
  return <output data-testid="where">{pathname + search + hash}</output>;
};
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Guide />
      <Where />
    </MemoryRouter>,
  );
const where = () => screen.getByTestId("where").textContent;
const press = (name: string) => fireEvent.click(screen.getAllByRole("link", { name })[0]);

beforeEach(() => {
  mockSnapshot.mockClear();
  window.open = jest.fn();
});

test.each([
  ["/guide", "앱 안"],
  ["/guide/docs", "Altsis 페이지 안"],
])("%s에서 연 문서의 링크와 차례는 %s에서 이어진다", (base) => {
  open(`${base}?doc=`);
  press("메뉴 위치 빠른 안내");
  expect(where()).toBe(`${base}?doc=user-guide%2Fwhere-to-find`);
  fireEvent.click(screen.getByRole("button", { name: "전체 목차" }));
  expect(where()).toBe(`${base}?doc=`);
});

test("따라 하기는 앱에서는 새 창으로, Altsis 페이지에서는 그 자리에서 연다", () => {
  const { unmount } = open("/guide?doc=");
  press("따라 하기");
  expect(window.open).toHaveBeenCalledWith(expect.stringMatching(/\/guide\/learn$/), "_blank", "noopener");
  expect(where()).toBe("/guide?doc=");
  unmount();
  open("/guide/docs?doc=");
  press("따라 하기");
  expect(window.open).toHaveBeenCalledTimes(1);
  expect(where()).toBe("/guide/learn");
});

test("Alter에는 앱 안에서 읽는 문서만 알린다", () => {
  const { unmount } = open("/guide?doc=");
  expect(mockSnapshot).toHaveBeenLastCalledWith(true);
  unmount();
  open("/guide/docs?doc=");
  expect(mockSnapshot).toHaveBeenLastCalledWith(false);
});
