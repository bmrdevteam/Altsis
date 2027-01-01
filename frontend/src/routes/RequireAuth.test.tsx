/** 관리 화면의 문은 계정 등급이 아니라 소속으로 정한 학교 관리자를 본다(서버 isAdManager와 같은 규칙). */
import fs from "fs";
import path from "path";
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from "react-router-dom";
import RequireAuth from "./RequireAuth";
import { AdminFallback } from "./redirects";

let mockAuth: { currentUser: unknown; currentSchool?: unknown };
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));

const at = (schoolAuth?: "manager" | "member") => [{ school: "s1", schoolId: "home", ...(schoolAuth ? { schoolAuth } : {}) }];
const signIn = (auth: string, schools: unknown[] = []) => {
  mockAuth = { currentUser: { academyId: "test", auth, schools }, currentSchool: schools.length ? { _id: "s1", schoolId: "home" } : undefined };
};

const open = (grades: string[]) =>
  render(
    <MemoryRouter initialEntries={["/test/home/admin"]}>
      <Routes>
        <Route path="/:academyId/:schoolId/admin" element={<RequireAuth auth={grades}><p>관리 화면</p></RequireAuth>} />
        <Route path="*" element={<p>다른 화면</p>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  window.alert = jest.fn();
});

const CASES: [string, unknown[], boolean, boolean][] = [
  ["admin", [], true, true],
  ["member", at("manager"), true, false],
  ["manager", at(), true, false],
  ["manager", at("member"), false, false],
  ["member", at("member"), false, false],
  ["owner", [], false, false],
];

test.each(CASES)("%s %j: 학교 관리자 화면 %s, 아카데미 관리자 화면 %s", (auth, schools, manager, admin) => {
  signIn(auth, schools);
  for (const [grades, opens] of [[["admin", "manager"], manager], [["admin"], admin]] as const) {
    const view = open([...grades]);
    expect(Boolean(screen.queryByText("관리 화면"))).toBe(opens);
    expect(window.alert).toHaveBeenCalledTimes(opens ? 0 : 1);
    (window.alert as jest.Mock).mockClear();
    view.unmount();
  }
});

test.each([
  ["admin", true],
  ["manager", false],
  ["member", false],
])("학교가 하나도 없는 %s: 학교를 만드는 화면 %s", (auth, opens) => {
  signIn(auth);
  render(
    <MemoryRouter initialEntries={["/admin"]}>
      <Routes>
        <Route path="/admin" element={<AdminFallback />}>
          <Route index element={<p>관리 화면</p>} />
        </Route>
        <Route path="/login" element={<p>로그인 화면</p>} />
      </Routes>
    </MemoryRouter>
  );
  expect(Boolean(screen.queryByText("관리 화면"))).toBe(opens);
});

test("막힌 주소에서 첫 화면으로 간 뒤 「뒤로」를 누르면 그 앞 화면이다", async () => {
  signIn("member", at("member"));
  const router = createMemoryRouter(
    [
      { path: "/test/home/boards", element: <p>보드</p> },
      { path: "/test/home/admin", element: <RequireAuth auth={["admin"]}><p>관리 화면</p></RequireAuth> },
      { path: "/test/home", element: <p>첫 화면</p> },
    ],
    { initialEntries: ["/test/home/boards", "/test/home/admin"], initialIndex: 1 }
  );
  render(<RouterProvider router={router} />);
  expect(await screen.findByText("첫 화면")).toBeInTheDocument();
  await act(() => router.navigate(-1));
  expect(screen.getByText("보드")).toBeInTheDocument();
  expect(window.alert).toHaveBeenCalledTimes(1);
});

test("학교 주소의 관리 화면은 모두 감싸개 안에 있다", () => {
  const source = fs.readFileSync(path.join(__dirname, "RouterPage.tsx"), "utf8");
  const prefixed = source.slice(source.indexOf('path=":academyId/:schoolId"'));
  const admin = prefixed.slice(prefixed.indexOf('<Route path="admin">'), prefixed.indexOf('path="forms"', prefixed.indexOf("error routes")));
  const pages = admin.split(/<Route\b/).filter((one) => one.includes("element={"));
  expect(pages.length).toBeGreaterThan(10);
  expect(pages.filter((one) => !/<RequireAuth auth=|<Navigate |<Http404 /.test(one))).toEqual([]);
});
