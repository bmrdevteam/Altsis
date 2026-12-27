import { act, render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import useLeaveGuard, { leavesPage, leavesTab } from "./useLeaveGuard";

let dirty = false;
let go: (to: string) => void = () => {};

const Page = () => {
  const navigate = useNavigate();
  go = navigate;
  useLeaveGuard(() => dirty);
  return <div>편집 화면</div>;
};

const renderApp = () =>
  render(
    <MemoryRouter initialEntries={["/edit"]}>
      <Routes>
        <Route path="/edit" element={<Page />} />
        <Route path="/list" element={<div>목록</div>} />
      </Routes>
    </MemoryRouter>
  );

describe("useLeaveGuard", () => {
  afterEach(() => jest.restoreAllMocks());

  test("고친 게 있으면 묻고, 취소하면 남는다", () => {
    dirty = true;
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    const { queryByText } = renderApp();
    act(() => go("/list"));
    expect(confirm).toHaveBeenCalled();
    expect(queryByText("편집 화면")).not.toBeNull();
  });

  test("고친 게 없으면 묻지 않고 나간다", () => {
    dirty = false;
    const confirm = jest.spyOn(window, "confirm");
    const { queryByText } = renderApp();
    act(() => go("/list"));
    expect(confirm).not.toHaveBeenCalled();
    expect(queryByText("목록")).not.toBeNull();
  });

  test("새로고침·탭 닫기에는 브라우저 확인 창을 띄운다", () => {
    dirty = true;
    renderApp();
    const e = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  test("같은 주소 안의 ?·# 변경은 나가는 것이 아니다", () => {
    expect(leavesPage("?tab=1", { pathname: "/edit" })).toBe(false);
    expect(leavesPage("/edit#a", { pathname: "/edit" })).toBe(false);
    expect(leavesPage("/list", { pathname: "/edit" })).toBe(true);
  });
});

test("탭 안 편집 화면은 다른 탭(# 변경)으로 가는 것도 떠나는 것으로 본다(#2572)", () => {
  window.history.replaceState(null, "", "/admin/schools/s1#" + encodeURIComponent("목표"));
  expect(leavesTab({ hash: "대시보드" })).toBe(true);
  expect(leavesTab({ hash: "목표" })).toBe(false);
  expect(leavesTab("#" + encodeURIComponent("목표"))).toBe(false);
  expect(leavesTab("/other")).toBe(true);
});

test("설정 화면처럼 ?tab=만 바뀌는 탭 이동도 떠나는 것으로 본다(#2650)", () => {
  window.history.replaceState(null, "", "/alt/settings?tab=memory");
  expect(leavesTab({ pathname: "/alt/settings", search: "?tab=skills", hash: "" })).toBe(true);
  expect(leavesTab("?tab=skills")).toBe(true);
  expect(leavesTab({ pathname: "/alt/settings", search: "?tab=memory&q=1", hash: "" })).toBe(false);
});
