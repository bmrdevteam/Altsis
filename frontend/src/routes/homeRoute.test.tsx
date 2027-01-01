/** 학교가 없는 계정(플랫폼 소유자, 학교 배정 전)의 첫 화면과 설정. 갈 곳을 못 찾아 로그인과 첫 화면 사이에서 멈추지 않는다. */
import { render, screen } from "@testing-library/react";
import RouterPage from "./RouterPage";

let mockAuth: any;
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth, useAuthMaybe: () => mockAuth }));
jest.mock("contexts/alterContext", () => ({ AlterProvider: ({ children }: any) => children, useAlterOptional: () => null }));
jest.mock("contexts/useServerTheme", () => ({ ServerThemeSync: () => null }));
jest.mock("layout/navbar/Navbar", () => ({ __esModule: true, default: () => null }));
jest.mock("../layout/sidebar/Sidebar", () => ({ __esModule: true, default: () => null }));
// 글 보기·편집기는 이 시험과 관계없고, 시험 환경이 읽지 못하는 라이브러리를 불러온다
jest.mock("components/markdown", () => ({}));
jest.mock("components/markdown/MarkdownViewer", () => ({}));
jest.mock("components/markdown/MarkdownWysiwygView", () => ({}));
jest.mock("components/markdown/canvas/CanvasCodeEditor", () => ({}));
jest.mock("../pages/owner/academies/Index", () => ({ __esModule: true, default: () => <p>아카데미 목록</p> }));
jest.mock("../pages/admin/schools/Index", () => ({ __esModule: true, default: () => <p>학교 목록</p> }));
jest.mock("../pages/settings/Index", () => ({ __esModule: true, default: () => <p>설정 화면</p> }));
jest.mock("../pages/index/Home", () => ({ __esModule: true, default: () => <p>학교 첫 화면</p> }));

const open = (path: string, user: object, currentSchool?: object) => {
  mockAuth = { currentUser: { _id: "u1", academyId: "alpha", schools: [], registrations: [], ...user }, currentSchool };
  window.history.replaceState(null, "", path);
  render(<RouterPage />);
};

test.each([
  ["/", "owner", "아카데미 목록", "/owner/academies"],
  ["/login", "owner", "아카데미 목록", "/owner/academies"],
  ["/owner", "owner", "아카데미 목록", "/owner/academies"],
  ["/boards", "owner", "아카데미 목록", "/owner/academies"],
  ["/settings", "owner", "설정 화면", "/settings"],
  ["/myaccount", "owner", "설정 화면", "/settings"],
  ["/", "admin", "학교 목록", "/admin/schools/list"],
  ["/settings", "admin", "설정 화면", "/settings"],
  ["/", "member", "설정 화면", "/settings"],
  ["/settings?tab=language", "member", "설정 화면", "/settings"],
])("%s — 학교 없는 %s: %s", async (path, auth, shown, address) => {
  open(path, { auth });
  expect(await screen.findByText(shown)).toBeInTheDocument();
  expect(window.location.pathname).toBe(address);
});

test("학교가 있으면 설정은 전과 같이 학교 주소에서 열린다", async () => {
  const school = { _id: "s1", schoolId: "dalbit" };
  open("/settings?tab=language", { auth: "member", schools: [{ school: "s1", schoolId: "dalbit" }] }, school);
  expect(await screen.findByText("설정 화면")).toBeInTheDocument();
  expect(window.location.pathname + window.location.search).toBe("/alpha/dalbit/settings?tab=language");
});
