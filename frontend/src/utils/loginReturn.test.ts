import { loginPathWithReturn, pathAfterLogin } from "./loginReturn";

const back = (next: string) => pathAfterLogin("alt", `?next=${encodeURIComponent(next)}`);

test("열려던 주소를 싣고, 로그인한 뒤 그 주소로 돌아간다", () => {
  const login = loginPathWithReturn("/alt/login", "alt", { pathname: "/alt/dayeval/boards/1", search: "?doc=2", hash: "#materials" });
  expect(login.startsWith("/alt/login?next=")).toBe(true);
  expect(pathAfterLogin("alt", login.slice(login.indexOf("?")))).toBe("/alt/dayeval/boards/1?doc=2#materials");
});

test("돌아갈 화면이 없으면 로그인 주소와 첫 화면 그대로다", () => {
  expect(loginPathWithReturn("/alt/login", "alt", { pathname: "/alt" })).toBe("/alt/login");
  expect(loginPathWithReturn("/alt/login", "alt", { pathname: "/alt/login" })).toBe("/alt/login");
  expect(pathAfterLogin("alt", "")).toBe("/");
});

test.each([
  "https://example.com/alt/x",
  "//example.com/alt/x",
  "/\\example.com/alt/x",
  "javascript:alert(1)",
  "/other/school/boards",
  "/alt/reset-password",
])("다른 사이트·다른 학원·로그인 화면(%s)으로는 가지 않는다", (next) => {
  expect(back(next)).toBe("/");
});
