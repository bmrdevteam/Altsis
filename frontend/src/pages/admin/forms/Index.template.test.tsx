/**
 * 양식 관리 화면의 「추가」 메뉴와 템플릿(#2787): 학교 관리자에게만 보이고, 「템플릿으로 저장」이 이름과 공유 범위를 보낸다.
 */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Forms from "./Index";

const mockForms = [
  { _id: "f1", title: "주 5일 7교시", type: "timetable", userName: "김교사" },
  { _id: "f2", title: "생활기록부", type: "print", userName: "김교사" },
];
const mockRForms = jest.fn();
const mockTemplateAPI = {
  RTemplates: jest.fn(),
  RTemplate: jest.fn(),
  CTemplate: jest.fn(),
  CApplyTemplate: jest.fn(),
  DTemplate: jest.fn(),
};
let mockUser: any;
const mockNavigate = jest.fn();

jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ FormAPI: { RForms: mockRForms } }),
  ALERT_ERROR: jest.fn(),
}));
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockTemplateAPI,
}));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: mockUser,
    currentSchool: { _id: "school-oid", schoolId: "nowhs" },
  }),
}));
jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: "modern" }),
}));
jest.mock("hooks/useRegisterAlterForm", () => ({
  __esModule: true,
  default: () => undefined,
}));
jest.mock("hooks/useAppNavigate", () => ({
  useAppNavigate: () => mockNavigate,
}));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "" }));

const manager = {
  _id: "me",
  auth: "admin",
  academyId: "ac",
  academyName: "시험학원",
};
const teacher = { ...manager, auth: "member", schools: [] };

const renderPage = (hash = "#시간표") =>
  render(
    <MemoryRouter initialEntries={[`/ac/nowhs/admin/forms${hash}`]}>
      <Forms />
    </MemoryRouter>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = manager;
  mockRForms.mockImplementation(async () => ({
    forms: mockForms.map((form) => ({ ...form })),
  }));
  mockTemplateAPI.RTemplates.mockResolvedValue({ templates: [] });
  mockTemplateAPI.RTemplate.mockRejectedValue(new Error("없음"));
  mockTemplateAPI.CTemplate.mockResolvedValue({ template: { _id: "t1" } });
  jest.spyOn(window, "alert").mockImplementation(() => {});
});

afterEach(() => {
  (window.alert as jest.Mock).mockRestore?.();
});

/** 위쪽의 「추가」 메뉴를 연다 */
const openStart = () =>
  fireEvent.click(screen.getByRole("button", { name: "추가" }));

test("「추가」 메뉴의 「템플릿」을 누르면 템플릿 창이 양식으로 열리고, 열린 탭의 종류가 맨 앞에 온다", async () => {
  const listed = (kind: string, title: string) => ({
    _id: `tpl-${kind}`,
    kind,
    title,
    version: 1,
    academyId: "ac",
    scope: "school",
  });
  mockTemplateAPI.RTemplates.mockResolvedValue({
    templates: [
      listed("timetable", "[템플릿] 시간표"),
      listed("print", "[템플릿] 출력 양식"),
    ],
  });
  renderPage("#출력");
  await screen.findByText("생활기록부");
  openStart();
  expect(
    screen.getAllByRole("menuitem").map((one) => one.textContent),
  ).toEqual(["새로 만들기", "템플릿", "파일로 만들기 (JSON)"]);
  fireEvent.click(screen.getByRole("menuitem", { name: "템플릿" }));
  await waitFor(() =>
    expect(
      screen
        .getAllByRole("heading", { level: 4 })
        .map((el) => el.textContent),
    ).toEqual(["출력", "시간표"]),
  );
});

test("목록의 「템플릿 저장」으로 이름과 공유 범위(나만·아카데미)를 정해 저장한다", async () => {
  renderPage();
  await screen.findByText("주 5일 7교시");
  // 열 머리와 줄 단추가 같은 글이다. 줄 단추(뒤쪽)를 누른다.
  fireEvent.click(screen.getAllByText("템플릿 저장").pop() as HTMLElement);

  const name = await screen.findByLabelText("이름");
  expect(name).toHaveValue("주 5일 7교시");
  fireEvent.change(name, { target: { value: "우리 시간표" } });
  expect(screen.getByRole("radio", { name: "나만" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  fireEvent.click(screen.getByRole("radio", { name: "아카데미" }));
  fireEvent.click(screen.getByRole("button", { name: "저장" }));

  await waitFor(() =>
    expect(mockTemplateAPI.CTemplate).toHaveBeenCalledWith({
      data: {
        kind: "timetable",
        source: "f1",
        title: "우리 시간표",
        scope: "school",
      },
    }),
  );
  await waitFor(() => expect(screen.queryByLabelText("이름")).toBeNull());
  expect(window.alert).toHaveBeenCalledWith("템플릿으로 저장했습니다.");
});

test("격자 보기의 양식 메뉴에도 「템플릿으로 저장」이 있다", async () => {
  const { container } = renderPage();
  await screen.findByText("주 5일 7교시");
  fireEvent.click(screen.getByTitle("격자로 보기"));
  const more = container.querySelector('[class*="more"]') as HTMLElement;
  fireEvent.click(more);
  fireEvent.click(await screen.findByText("템플릿으로 저장"));
  expect(await screen.findByLabelText("이름")).toHaveValue("주 5일 7교시");
});

test("학교 관리자가 아니면 시작 메뉴에도 목록에도 템플릿이 없다", async () => {
  mockUser = teacher;
  const { container } = renderPage();
  await screen.findByText("주 5일 7교시");
  if (screen.queryByRole("button", { name: "추가" })) openStart();
  expect(screen.queryByRole("menuitem", { name: "템플릿" })).toBeNull();
  expect(screen.queryByText("템플릿 저장")).toBeNull();

  fireEvent.click(screen.getByTitle("격자로 보기"));
  fireEvent.click(container.querySelector('[class*="more"]') as HTMLElement);
  expect(await screen.findByText("복사하기")).toBeInTheDocument();
  expect(screen.queryByText("템플릿으로 저장")).toBeNull();
});
