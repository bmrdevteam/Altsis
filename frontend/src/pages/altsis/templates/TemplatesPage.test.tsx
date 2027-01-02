/** 소개 페이지의 「템플릿」: 갈래마다 펼치고, 찾고, 크게 보고, 앱에서 연다. 언어도 여기서 바꾼다. */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, useLocation } from "react-router-dom";
import i18n from "i18n";
import I18nSync from "i18n/I18nSync";
import { setVisitorLocale } from "i18n/visitorLocale";
import { pendingTemplatePath } from "components/template/page/templateLink";
import AltsisPages from "../Index";

let mockUser: { academyId: string } | null = null;
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: mockUser }), useAuthMaybe: () => ({ currentUser: mockUser }) }));
jest.mock("i18n/useGuestLocale", () => ({ useGuestLocale: () => true }));
jest.mock("pages/guide/Index", () => ({ __esModule: true, default: () => null }));
jest.mock("components/template/page/scenes", () => ({
  scenesOf: ({ kind, title }: { kind: string; title: string }, school: string) =>
    (kind === "boardActivity" ? ["document", "look", "results", "rows"] : ["form:0", "form:1", "contents"]).map((key) => ({ key, label: key, body: () => <p>{`${title} ${key} ${school}`}</p> })),
}));
jest.mock("axios");
const get = axios.get as jest.Mock;

const one = (key: string, title: string, more = {}) => ({ key, kind: "boardActivity", title, description: `${title} 설명`, locale: "ko", payload: {}, ...more });
const CATALOG = {
  chapters: [
    { key: "class", boards: ["b"], items: ["absence", "leave"] },
    { key: "record", boards: [], items: ["pack"] },
  ],
  templates: [
    one("b", "학급 보드", { kind: "board", inside: ["absence"] }),
    one("absence", "결석 신고서", { _id: "t1" }),
    one("leave", "조퇴 신청"),
    one("pack", "생활기록부", { kind: "pack", payload: { forms: [{ type: "timetable" }, { type: "print" }] } }),
  ],
};

beforeAll(() => {
  window.ResizeObserver = class {
    constructor(private say: ResizeObserverCallback) {}
    observe() {
      this.say([{ contentRect: { width: 397 } } as ResizeObserverEntry], this as never);
    }
    disconnect() {}
    unobserve() {}
  } as never;
  window.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  } as never;
});
beforeEach(() => {
  mockUser = null;
  sessionStorage.clear();
  get.mockReset().mockResolvedValue({ data: CATALOG });
});
afterEach(async () => {
  await act(async () => void setVisitorLocale(null));
});

const Where = () => <output data-testid="where">{useLocation().pathname + useLocation().search}</output>;
const open = async (path = "/guide/templates") => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <I18nSync>
        <AltsisPages />
      </I18nSync>
      <Where />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { level: 2, name: "기록·증명서" });
};
const where = () => screen.getByTestId("where").textContent;
const names = () => screen.getAllByRole("heading", { level: 3 }).map((title) => title.textContent);

test("갈래마다 펼치고, 갈래와 말로 거른다", async () => {
  await open();
  expect(names()).toEqual(["결석 신고서", "조퇴 신청", "생활기록부"]);
  fireEvent.click(screen.getByRole("button", { name: "학급" }));
  expect(names()).toEqual(["결석 신고서", "조퇴 신청"]);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: " 조퇴 " } });
  expect(names()).toEqual(["조퇴 신청"]);
  expect(screen.queryByText("학급 보드")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "없는말" } });
  expect(screen.getByText(/찾는 템플릿이 없습니다/)).toBeInTheDocument();
});

test("크게 보면 칸 목록을 뺀 자리들이 예시 학교 이름과 함께 나오고, 앞뒤로 넘기고 닫는다", async () => {
  await open();
  fireEvent.click(screen.getByRole("link", { name: "결석 신고서" }));
  const viewer = screen.getByRole("dialog", { name: "결석 신고서" });
  expect(within(viewer).getByText("결석 신고서 document 달빛고등학교")).toBeInTheDocument();
  expect(within(within(viewer).getByRole("group")).getAllByRole("button")).toHaveLength(3);
  fireEvent.keyDown(viewer, { key: "ArrowRight" });
  expect(where()).toBe("/guide/templates?view=leave");
  fireEvent.click(screen.getByRole("button", { name: "앞 템플릿" }));
  fireEvent.click(screen.getByRole("button", { name: "앞 템플릿" }));
  const board = screen.getByRole("dialog", { name: "학급 보드" });
  expect(within(board).getByRole("link", { name: "결석 신고서" })).toHaveAttribute("href", "/guide/templates?view=absence");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(where()).toBe("/guide/templates");
});

test("양식 세트는 인쇄하는 양식이 먼저 보인다", async () => {
  await open("/guide/templates?view=pack");
  expect(screen.getByText(/^생활기록부 form:1/)).toBeInTheDocument();
});

test("「사용하기」는 이 서버에 든 템플릿에만 있고, 로그인하지 않았으면 로그인한 뒤에 열 것을 적어 둔다", async () => {
  await open("/guide/templates?view=leave");
  expect(screen.queryByRole("link", { name: "사용하기" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "앞 템플릿" }));
  const use = screen.getByRole("link", { name: "사용하기" });
  expect(use).toHaveAttribute("href", "/login");
  fireEvent.click(use);
  expect(pendingTemplatePath()).toBe("/boards?template=t1");
  expect(pendingTemplatePath()).toBe("");
});

test("적어 둔 템플릿은 10분이 지나면 열지 않는다", () => {
  sessionStorage.setItem("altsis.template", JSON.stringify({ id: "t1", at: 0 }));
  expect(pendingTemplatePath(10 * 60 * 1000 + 1)).toBe("");
});

test("로그인한 사람은 바로 앱에서 열고, 언어 단추가 없다", async () => {
  mockUser = { academyId: "bmr" };
  await open("/guide/templates?view=absence");
  expect(screen.getByRole("link", { name: "사용하기" })).toHaveAttribute("href", "/boards?template=t1");
  expect(screen.queryByRole("button", { name: "English" })).toBeNull();
});

test("언어 단추를 누르면 영어로 바뀌고 영어 템플릿을 읽는다. 다시 누르면 돌아온다", async () => {
  await open();
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "English" })));
  expect(i18n.language).toBe("en");
  expect(await screen.findByRole("heading", { level: 2, name: "Records" })).toBeInTheDocument();
  expect(get.mock.calls.map(([, { params }]) => params.locale)).toEqual(["ko", "en"]);
  expect(localStorage.getItem("AppVisitorLocale")).toBe("en");
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Korean" })));
  expect(i18n.language).toBe("ko");
});

test("읽지 못하면 알린다", async () => {
  get.mockRejectedValue(new Error("꺼짐"));
  render(
    <MemoryRouter initialEntries={["/guide/templates"]}>
      <AltsisPages />
    </MemoryRouter>,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("페이지를 열지 못했습니다");
});
