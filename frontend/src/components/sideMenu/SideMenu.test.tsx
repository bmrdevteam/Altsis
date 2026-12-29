/** 왼쪽 메뉴: PC는 첫 항목이 열리고, 휴대폰은 목록에서 들어갔다가 뒤로 가기로 돌아온다. 옛 탭 주소도 열린다. */
import { cloneElement, useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { PageActions } from "./PageHead";
import { readScreenSnapshot } from "utils/alterScreenText";
import LinkMenu, { LinkMenuItem } from "./LinkMenu";
import SideMenu, { SideMenuGroup } from "./SideMenu";

jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { academyId: "a" } }) }));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "" }));
let mockNarrow = false;
jest.mock("hooks/useNarrow", () => ({ __esModule: true, default: () => mockNarrow }));

const groups: SideMenuGroup[] = [
  {
    key: "school",
    label: "학교",
    items: [
      { key: "학기", label: "Seasons", icon: "eventCalendar", tone: "blue", element: <p>season panel</p> },
      {
        key: "사용자",
        label: "Users",
        icon: "users", tone: "teal",
        element: (
          <PageActions count={3}>
            <button type="button">Add</button>
          </PageActions>
        ),
      },
    ],
  },
  {
    key: "features",
    label: "기능",
    items: [
      { key: "기능", label: "On and off", icon: "checkCircle", tone: "gray", element: <p>switch panel</p>, legacy: ["채팅", "학부모"] },
      { key: "알림", label: "Notifications", icon: "notification", tone: "pink", element: <p>notice panel</p> },
    ],
    inline: { covers: ["기능"], element: <p>inline switches</p> },
  },
];
const onHome = jest.fn();

const setup = (entry: string) => {
  const router = createMemoryRouter(
    [{ path: "*", element: <SideMenu title="Haessal" onHome={onHome} groups={groups} /> }],
    { initialEntries: ["/start", entry] }
  );
  render(<RouterProvider router={router} />);
  return router;
};
const hashOf = (router: ReturnType<typeof setup>) => decodeURIComponent(router.state.location.hash);

describe("PC", () => {
  beforeEach(() => {
    mockNarrow = false;
  });

  test("해시가 없으면 첫 항목이 열리고, 누르면 주소와 내용이 바뀐다", () => {
    const router = setup("/admin/schools/1");
    expect(hashOf(router)).toBe("#학기");
    expect(screen.getByText("season panel")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(hashOf(router)).toBe("#알림");
    expect(screen.getByText("notice panel")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Notifications" }).getAttribute("aria-current")).toBe("page");
  });

  test("없어진 탭의 옛 주소는 모은 화면으로 넘기고 물음표 뒤는 그대로 둔다", () => {
    const router = setup("/admin/schools/1?item=9#채팅");
    expect(hashOf(router)).toBe("#기능");
    expect(router.state.location.search).toBe("?item=9");
    expect(screen.getByText("switch panel")).toBeTruthy();
  });

  test("접으면 기기에 기억하고, 접힌 메뉴에서도 이름으로 눌러 옮긴다", () => {
    window.localStorage.removeItem("altsis:adminMenuFolded");
    setup("/admin/schools/1");
    const toggle = screen.getByRole("button", { name: "메뉴 접기" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(window.localStorage.getItem("altsis:adminMenuFolded")).toBe("1");
    expect(screen.getByRole("button", { name: "메뉴 펼치기" }).getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText("notice panel")).toBeTruthy();
    cleanup();
    setup("/admin/schools/1");
    fireEvent.click(screen.getByRole("button", { name: "메뉴 펼치기" }));
    expect(window.localStorage.getItem("altsis:adminMenuFolded")).toBe("0");
  });

  test("Alter는 메뉴 이름은 빼고 학교 이름과 내용을 읽는다", () => {
    setup("/admin/schools/1#학기");
    const text = JSON.stringify(readScreenSnapshot(document.body, "#학기"));
    expect(text).toContain("Haessal");
    expect(text).toContain("season panel");
    expect(text).not.toContain("Notifications");
  });

  test("화면의 단추와 개수는 제목 줄에 그린다", () => {
    setup("/admin/schools/1#사용자");
    const head = screen.getByRole("heading", { level: 2, name: "Users" }).parentElement as HTMLElement;
    expect(head.contains(screen.getByRole("button", { name: "Add" }))).toBe(true);
    expect(head.textContent).toContain("3");
  });
});

describe("휴대폰", () => {
  beforeEach(() => {
    mockNarrow = true;
  });

  test("해시가 없으면 목록이고, 스위치로 대신한 항목은 줄로 또 나오지 않는다", () => {
    const router = setup("/admin/schools/1");
    expect(hashOf(router)).toBe("");
    expect(screen.getByText("inline switches")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /On and off/ })).toBeNull();
    expect(screen.queryByText("season panel")).toBeNull();
    // Alter가 목록의 스위치를 읽는다
    expect(JSON.stringify(readScreenSnapshot(document.body, ""))).toContain("inline switches");
  });

  test("들어간 화면에서 뒤로 가면 목록으로 돌아오고, 기록이 쌓이지 않는다", async () => {
    const router = setup("/admin/schools/1");
    fireEvent.click(screen.getByRole("button", { name: "Seasons" }));
    expect(screen.getByText("season panel")).toBeTruthy();
    await act(async () => void fireEvent.click(screen.getByRole("heading", { level: 2 })));
    expect(hashOf(router)).toBe("");
    await act(async () => void router.navigate(-1));
    expect(router.state.location.pathname).toBe("/start");
  });

  test("링크로 바로 연 화면에서도 목록으로 갈 수 있다", async () => {
    const router = setup("/admin/schools/1#학기");
    expect(screen.getByText("season panel")).toBeTruthy();
    await act(async () => void fireEvent.click(screen.getByRole("heading", { level: 2 })));
    expect(hashOf(router)).toBe("");
    expect(screen.getByText("inline switches")).toBeTruthy();
  });
});

test.each([
  ["SideMenu", <SideMenu title="Haessal" groups={[{ key: "g", label: "g", items: [{ key: "a", label: "A", icon: "users", tone: "teal", element: <input aria-label="memo" /> }] }]} />],
  [
    "LinkMenu",
    <LinkMenu label="Admin" current="a" items={["a", "b"].map((key) => ({ key, label: key, to: `/${key}`, icon: "users", tone: "teal" }) as LinkMenuItem)}>
      <input aria-label="memo" />
    </LinkMenu>,
  ],
])("%s: 기기를 돌려 너비가 바뀌어도 쓰던 글이 남는다", (_name, menu) => {
  mockNarrow = false;
  // 라우터 화면은 바뀐 것이 있어야 다시 그린다. 그릴 때마다 새로 주려고 함수로 감싼다
  let redraw = () => {};
  const Screen = () => {
    const [, set] = useState(0);
    redraw = () => set((n) => n + 1);
    return cloneElement(menu);
  };
  render(<RouterProvider router={createMemoryRouter([{ path: "*", element: <Screen /> }], { initialEntries: ["/x#a"] })} />);
  fireEvent.change(screen.getByLabelText("memo"), { target: { value: "쓰던 글" } });
  for (const narrow of [true, false]) {
    mockNarrow = narrow;
    act(() => redraw());
    expect((screen.getByLabelText("memo") as HTMLInputElement).value).toBe("쓰던 글");
  }
});
