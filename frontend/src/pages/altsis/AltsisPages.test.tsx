/** Altsis 페이지: 안내 자리에서 열리고, 강좌·기능·새 소식을 찾아볼 수 있다. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import i18n from "i18n";
import { HideOnPublicApp, LegacyRedirect } from "routes/redirects";
import { guideHref } from "pages/guide/guidePath";
import GuidePlace from "./GuidePlace";
import { NEWS } from "./news.generated";
import { latestNews, newsIn } from "./newsList";

let mockUser: { academyId: string; auth: string } | null = null;
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: mockUser, currentSchool: mockUser && { school: "s1", schoolId: "hs" } }) }));
const mockGuestLocale = jest.fn();
jest.mock("i18n/useGuestLocale", () => ({ useGuestLocale: () => mockGuestLocale() }));
jest.mock("utils/lastContext", () => ({ homeSchoolId: () => "hs" }));
jest.mock("pages/oauth/pendingConsent", () => ({ pendingConsentPath: () => "", pendingDraftPath: () => "" }));
jest.mock("pages/guide/Index", () => ({ __esModule: true, default: () => <p>안내 문서 화면</p> }));
jest.mock("components/screenDemo/useFilm", () => ({ useFilm: () => null }));
jest.mock("axios");
const get = axios.get as jest.Mock;

beforeAll(() => {
  window.ResizeObserver = window.ResizeObserver ?? (class { observe() {} disconnect() {} unobserve() {} } as never);
});
beforeEach(() => {
  mockUser = null;
  localStorage.clear();
  get.mockReset();
});

const Where = () => {
  const { pathname, search, hash } = useLocation();
  return <output data-testid="where">{pathname + search + hash}</output>;
};
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <HideOnPublicApp>
        <p>앱의 메뉴</p>
      </HideOnPublicApp>
      <Routes>
        <Route index element={<LegacyRedirect />} />
        <Route path="login" element={<p>아카데미 고르기</p>} />
        <Route path="guide" element={<GuidePlace />} />
        <Route path="guide/:page" element={<GuidePlace />} />
        <Route path=":academyId/:schoolId">
          <Route index element={<p>학교 첫 화면</p>} />
        </Route>
        <Route path=":academyId/:schoolId/guide/*" element={<GuidePlace />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
const where = () => screen.getByTestId("where").textContent;
const page = (body: string, script = "") => `<html><head><title>t</title></head><body>${body}${script}</body></html>`;

test.each(["/guide", "/aca/hs/guide"])("전체 목차(%s)는 첫 페이지가 아니라 안내 문서를 연다", (base) => {
  open(guideHref(base, "INDEX.md"));
  expect(screen.getByText("안내 문서 화면")).toBeInTheDocument();
});

describe("첫 페이지", () => {
  test("로그인하기 전에도 안내 자리에서 앱에 든 문서를 보인다. 고른 홈페이지를 읽지 못해도 열린다", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    get.mockImplementation((url: string) => (url.includes("/api/") ? Promise.reject(new Error("꺼짐")) : Promise.resolve({ status: 200, data: page("처음 것") })));
    open("/guide");
    expect((await screen.findByTitle(/^Altsis/)).getAttribute("srcdoc")).toContain("처음 것");
    expect(get).toHaveBeenCalledWith("/altsis/home.html", expect.anything());
    expect(screen.getByRole("link", { name: "로그인" })).toHaveAttribute("href", "/login");
  });

  test("소유자가 고른 홈페이지가 있으면 그것을 보인다", async () => {
    get.mockResolvedValue({ status: 200, data: page("고친 것") });
    open("/guide/start");
    expect((await screen.findByTitle("도입")).getAttribute("srcdoc")).toContain("고친 것");
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][0]).toMatch(/\/api\/platform\/front\/start$/);
  });

  test("문서 안의 링크는 그 틀에서 온 것만, 정해 둔 자리로만 연다", async () => {
    get.mockResolvedValue({ status: 200, data: page("글", "<script>1</script>") });
    open("/guide");
    const frame = (await screen.findByTitle(/^Altsis/)) as HTMLIFrameElement;
    const say = (data: unknown, source: unknown = frame.contentWindow) => act(() => void window.dispatchEvent(new MessageEvent("message", { data, source: source as Window })));
    say({ altsisSiteGo: "/guide/news" }, window);
    say({ altsisSiteGo: "/owner/platform" });
    expect(where()).toBe("/guide");
    say({ altsisSiteGo: "/guide/learn#signup" });
    expect(where()).toBe("/guide/learn#signup");
  });

  test("맨 앞 주소는 안내를 거치지 않고 로그인으로 간다", () => {
    open("/");
    expect(where()).toBe("/login");
  });

  test("로그인한 사람은 제 학교로 간다", () => {
    mockUser = { academyId: "bmr", auth: "member" };
    open("/");
    expect(screen.getByText("학교 첫 화면")).toBeInTheDocument();
  });
});

test("로그인하기 전에 문서를 가리키는 주소로 오면 Altsis 페이지 안에서 연다", () => {
  open("/guide?doc=user-guide#roles");
  expect(where()).toBe("/guide/docs?doc=user-guide#roles");
  expect(screen.getByRole("link", { name: "안내 문서" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByText("안내 문서 화면")).toBeInTheDocument();
});

describe("로그인한 사람", () => {
  beforeEach(() => void (mockUser = { academyId: "bmr", auth: "member" }));

  test.each(["/guide", "/guide/learn", "/guide/news"])("Altsis 페이지(%s)는 앱의 메뉴 없이 열리고, 앱으로 돌아가는 단추가 있다", async (path) => {
    get.mockResolvedValue({ status: 200, data: page("글") });
    await act(async () => void open(path));
    expect(screen.queryByText("앱의 메뉴")).toBeNull();
    expect(screen.getByRole("link", { name: "앱 열기" })).toHaveAttribute("href", "/");
  });

  test.each(["/guide?doc=", "/bmr/hs/guide?doc=user-guide"])("안내 문서(%s)는 앱 안에서 연다", (path) => {
    open(path);
    expect(screen.getByText("앱의 메뉴")).toBeInTheDocument();
    expect(screen.getByText("안내 문서 화면")).toBeInTheDocument();
  });

  test("학교 안의 안내 주소는 문서를 열고, 전에 쓰던 Altsis 페이지 주소는 따로 열리는 그 쪽으로 간다", () => {
    open("/bmr/hs/guide");
    expect(where()).toBe("/bmr/hs/guide?doc=");
    cleanup();
    open("/bmr/hs/guide/learn#signup");
    expect(where()).toBe("/guide/learn#signup");
  });
});

test.each([null, { academyId: "bmr", auth: "member" }])("위쪽 메뉴의 「안내 문서」는 로그인했어도 앱으로 가지 않고 그 페이지 안에서 연다", (user) => {
  mockUser = user;
  open("/guide/news");
  fireEvent.click(screen.getByRole("link", { name: "안내 문서" }));
  expect(where()).toBe("/guide/docs?doc=");
  expect(screen.getByText("안내 문서 화면")).toBeInTheDocument();
  expect(screen.queryByText("앱의 메뉴")).toBeNull();
  expect(screen.getByRole("navigation", { name: "Altsis 페이지 메뉴" })).toBeInTheDocument();
});

describe("따라 하기", () => {
  const title = (name: string) => screen.getByRole("heading", { level: 2, name });
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

  test("빠르게 시작하기부터 보이고, 마치면 다음 강의로 가며 마친 강의를 기억한다", () => {
    const { unmount } = open("/guide/learn");
    expect(title("교사 빠르게 시작하기")).toBeInTheDocument();
    expect(title("처음 로그인하기")).toBeInTheDocument();
    press("다음: 잠금화면으로 알림 받기");
    expect(where()).toBe("/guide/learn?who=teacher#push");
    unmount();
    open("/guide/learn");
    expect(title("잠금화면으로 알림 받기")).toBeInTheDocument();
  });

  test.each([
    ["교사", 6],
    ["관리자", 7],
    ["학생", 5],
    ["학부모", 5],
  ])("%s: 빠르게 시작하기를 끝까지 이어 하면 전체 강의로 이어진다", (who, count) => {
    open("/guide/learn");
    press(who);
    const steps = screen.getByRole("navigation", { name: "빠르게 시작하기" });
    expect(within(steps).getAllByRole("listitem")).toHaveLength(count);
    for (let i = 1; i < count; i += 1) press(/^다음: /);
    press("마치기");
    fireEvent.click(within(title("준비가 끝났어요").parentElement as HTMLElement).getByRole("button"));
    expect(where()).toMatch(/^\/guide\/learn\?view=all&who=/);
  });

  test("전체 강의는 장의 이름부터 보이고, 장을 열면 묶음마다 강의가 나온다", () => {
    open("/guide/learn?view=all");
    expect(screen.queryByText("수강 신청하기")).toBeNull();
    press(/수업과 수강/);
    expect(where()).toBe("/guide/learn?view=class&who=all");
    press(/수강 신청하기/);
    expect(where()).toBe("/guide/learn?view=class&who=all#enroll");
    press("‹ 수업과 수강");
    expect(title("수업과 수강")).toBeInTheDocument();
  });

  test("사람을 고르면 그 사람의 강의만 나온다. 주소로 연 다른 사람의 강의는 모두를 보인다", () => {
    const { unmount } = open("/guide/learn?view=class&who=student");
    expect(screen.getByText("수강 신청하기")).toBeInTheDocument();
    expect(screen.queryByText("수업 열기")).toBeNull();
    // 그 사람의 강의가 없는 장에 있었으면 장 목록으로 간다
    press("모두");
    press("학부모");
    expect(where()).toBe("/guide/learn?view=class&who=parent");
    unmount();
    open("/guide/learn?who=student#school");
    expect(screen.getByRole("button", { name: "모두" })).toHaveAttribute("aria-pressed", "true");
    expect(title("학교 만들기")).toBeInTheDocument();
  });

  test("낱말로 찾아 연다", () => {
    open("/guide/learn?view=all");
    const box = screen.getByRole("searchbox");
    fireEvent.change(box, { target: { value: "출석부 쓰기" } });
    press(/출석부 쓰기/);
    expect(title("출석부 쓰기")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /문학 탐구의 출석부/ })).toHaveAttribute("src", "/guide-images/1-06-1.webp");
    expect(box).toHaveValue("");
    fireEvent.change(box, { target: { value: "없는말없는말" } });
    expect(screen.getByText(/맞는 강의가 없습니다/)).toBeInTheDocument();
  });

  test("자세한 글은 기능과 안내 문서로 이어진다", () => {
    open("/guide/learn#syllabus");
    expect(screen.getByRole("link", { name: "수업 개설" })).toHaveAttribute("href", "/guide/features#course");
    expect(screen.getByRole("link", { name: "수업 관리" }).getAttribute("href")).toMatch(/^\/guide\/docs\?doc=user-guide/);
  });
});

test("기능: 키로 고르고 말로 찾는다", async () => {
  open("/guide/features");
  expect(screen.getAllByRole("article").length).toBe(29);
  fireEvent.click(screen.getByRole("button", { name: "Shift" }));
  const shift = screen.getAllByRole("article").length;
  expect(shift).toBeLessThan(29);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "입금 계좌" } });
  expect(screen.getAllByRole("article")).toHaveLength(1);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "없는말없는말" } });
  expect(screen.getByText(/찾는 기능이 없습니다/)).toBeInTheDocument();
});

test("새 소식: 날짜마다 보이고, 찾으면 작은 고침도 펼친다", async () => {
  const { container } = open("/guide/news");
  expect(screen.getAllByRole("heading", { level: 2 })[0]).toHaveTextContent(/^\d{4}년 \d+월 \d+일$/);
  expect(container.querySelector("details[open]")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "메모 벽" } });
  expect(screen.getByText("메모 벽")).toBeInTheDocument();
  await waitFor(() => expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1));
});

describe("영어 화면", () => {
  const HANGUL = /[ㄱ-ㅎ가-힣]/;
  beforeEach(async () => void (await i18n.changeLanguage("en")));
  afterEach(async () => void (await act(async () => void (await i18n.changeLanguage("ko")))));

  test.each(["/guide/features", "/guide/learn", "/guide/learn?view=all", "/guide/learn?view=people", "/guide/learn#evaldraft", "/guide/learn#attendance", "/guide/news"])("%s에 한글이 없다", (path) => {
    const { container } = open(path);
    expect(container.innerHTML.length).toBeGreaterThan(1000);
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  test("첫 페이지는 영어 문서를 받고, 영어 글이 있는 새 소식으로 채운다", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    get.mockImplementation((url: string) => (url.includes("/api/") ? Promise.reject(new Error("꺼짐")) : Promise.resolve({ status: 200, data: page('<a data-altsis-news="1"><b data-news-title>x</b></a>') })));
    open("/guide");
    expect((await screen.findByTitle(/^Altsis/)).getAttribute("srcdoc")).toContain(latestNews(newsIn("en", NEWS), 1)[0].title);
    expect(get).toHaveBeenCalledWith("/altsis/en/home.html", expect.anything());
  });
});
