/** 문서 화면: 역할과 양식의 허용 범위에 따라 보이는 단추·탭 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter } from "react-router-dom";
import { accountLocal, setStorageAccount } from "utils/accountStorage";
import Docs from "./Index";

let mockRole = "teacher";
let mockManager = false;
let mockIssue: object | undefined;
let mockLocalRegs: object[] | undefined = [];
const FORMS = [{ _id: "f1", title: "대시보드" }, { _id: "f2", title: "성적표" }];
let mockForms = FORMS;
const mockTodo = jest.fn();
const mockDocData = jest.fn();
const mockIssues = jest.fn();

jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentSchool: { school: "s", schoolId: "bmrhs" },
    currentSeason: mockLocalRegs && { registrations: mockLocalRegs },
    currentRegistration: { _id: "me", role: mockRole },
    currentUser: { userId: "u" },
  }),
}));
jest.mock("utils/schoolManager", () => ({ isSchoolManager: () => mockManager }));
jest.mock("hooks/useRegisterAlterDocsReview", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({
    FormAPI: {
      RForms: async () => ({ forms: mockForms }),
      RForm: async ({ params }: any) => ({ form: { _id: params._id, title: params._id, data: [], issue: mockIssue } }),
    },
  }),
}));
jest.mock("hooks/useDocIssueAPI", () => ({
  __esModule: true,
  default: () => ({ RDocRequests: mockTodo, RDocData: mockDocData, RDocIssues: mockIssues }),
}));
jest.mock("editor/EditorParser", () => ({
  __esModule: true,
  default: ({ data, dbData, defaultValues, onChange }: any) => (
    <div data-testid="paper" data-filled={JSON.stringify(defaultValues || {})} onClick={() => onChange?.({ 총점: "95" })}>
      {`${data?.title}:${dbData ? "자료" : "빈 양식"}`}
    </div>
  ),
}));
jest.mock("components/loading/Loading", () => ({ __esModule: true, default: () => <div>불러오는 중</div> }));
jest.mock("components/select/Select", () => ({
  __esModule: true,
  default: ({ options, onChange }: any) => (
    <div data-testid="forms">
      {options.map((o: any) => (
        <i key={o.value} onClick={() => onChange(o.value)}>{`${o.text},`}</i>
      ))}
    </div>
  ),
}));
jest.mock("pages/admin/forms/FormIssuePopup", () => ({ __esModule: true, default: () => <div>발급 설정 창</div> }));
jest.mock("./DocNumberPopup", () => ({ __esModule: true, default: () => <div>번호와 서명 창</div> }));
jest.mock("./ApprovalList", () => ({ __esModule: true, default: () => <div>결재 목록</div> }));
jest.mock("./IssueList", () => ({ __esModule: true, default: ({ onShown, onCancelled }: any) => <div onClick={() => onShown(true)} onDoubleClick={onCancelled}>발급본 목록</div> }));
jest.mock("./RequestSheet", () => ({ __esModule: true, default: ({ onSent }: any) => <button onClick={onSent}>보냄</button> }));

const kid = (id: string, userName: string) => ({ _id: id, user: `u-${id}`, userId: id, userName, role: "student", grade: "1학년" });
const page = (state?: object, hash = "") => (
  <MemoryRouter initialEntries={[{ pathname: "/docs", state, hash }]}>
    <Link to="/docs#approvals">결재 바로가기</Link>
    <Docs />
  </MemoryRouter>
);
const show = async (state?: object) => {
  const { rerender } = render(page(state));
  await waitFor(() => expect(screen.queryByText("불러오는 중")).toBeNull());
  /** 학기 자료가 바뀐 뒤 다시 그린다 */
  return (regs: object[]) => {
    mockLocalRegs = regs;
    rerender(page(state));
  };
};
const names = () => screen.getAllByRole("button").map((b) => b.getAttribute("aria-label") || b.textContent);

beforeEach(() => {
  localStorage.clear();
  setStorageAccount("teacher");
  mockRole = "teacher";
  mockManager = false;
  mockIssue = undefined;
  mockForms = FORMS;
  mockLocalRegs = [kid("r1", "김별"), kid("r2", "김솔")];
  mockTodo.mockReset().mockResolvedValue([]);
  mockDocData.mockReset().mockResolvedValue({ s: {} });
  mockIssues.mockReset().mockResolvedValue([]);
});

describe("문서 화면", () => {
  test("교사: 고르기 전에는 빈 양식, 최근 학생을 누르면 바로 열린다", async () => {
    accountLocal.setItem("docsStudentPickerRecent_bmrhs", JSON.stringify([{ uid: "u-r2" }]));
    await show();
    expect(screen.getByTestId("paper").textContent).toBe("f1:빈 양식");
    expect(names()).toEqual(["인쇄", "설정", "실시간", "발급본", "김솔"]);
    expect(mockDocData).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("김솔"));
    await waitFor(() => expect(screen.getByTestId("paper").textContent).toBe("f1:자료"));
    expect(mockDocData).toHaveBeenCalledWith({ form: "f1", registration: "r2" });
  });

  test("발급본 탭에서는 발급본이 펼쳐져야 「인쇄」를 누를 수 있다", async () => {
    await show({ docTab: "issued", docForm: "f2", docStudent: "u-r2" });
    await waitFor(() => expect(screen.getByText("발급본 목록")).toBeTruthy());
    const print = screen.getByRole("button", { name: "인쇄" });
    expect(print).toBeDisabled();
    fireEvent.click(screen.getByText("발급본 목록"));
    expect(print).toBeEnabled();
  });

  const filled = () => JSON.parse(screen.getByTestId("paper").dataset.filled || "{}");

  test("쓴 값은 발급본을 보고 와도 남고, 학생을 바꾸면 비운다(#2532)", async () => {
    mockIssue = { view: "both", request: true };
    await show({ docTab: "live", docForm: "f2", docStudent: "u-r2" });
    await waitFor(() => expect(screen.getByTestId("paper").textContent).toBe("f2:자료"));
    fireEvent.click(screen.getByTestId("paper"));
    fireEvent.click(screen.getByText("발급본"));
    fireEvent.click(screen.getByText("실시간"));
    await waitFor(() => expect(filled()).toEqual({ 총점: "95" }));
    fireEvent.click(screen.getByText(/김솔/));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "김별" } });
    fireEvent.click(await screen.findByRole("option", { name: /김별/ }));
    await waitFor(() => expect(mockDocData).toHaveBeenLastCalledWith({ form: "f2", registration: "r1" }));
    await waitFor(() => expect(filled()).toEqual({}));
  });

  test("신청하거나 취소하면 결재할 수를 다시 센다(#2536)", async () => {
    mockIssue = { view: "both", request: true };
    await show({ docTab: "live", docForm: "f2", docStudent: "u-r2" });
    mockTodo.mockResolvedValue([{}, {}]);
    fireEvent.click(await screen.findByText("신청"));
    fireEvent.click(screen.getByText("보냄"));
    await waitFor(() => expect(screen.getByRole("button", { name: /^결재/ }).textContent).toBe("결재2"));
    mockTodo.mockResolvedValue([{}]);
    fireEvent.doubleClick(screen.getByText("발급본 목록"));
    await waitFor(() => expect(screen.getByRole("button", { name: /^결재/ }).textContent).toBe("결재1"));
  });

  test("결과 알림으로 들어오면 그 양식과 학생의 발급본이 열린다(#2368)", async () => {
    await show({ docTab: "issued", docForm: "f2", docStudent: "u-r2" });
    await waitFor(() => expect(screen.getByText("발급본 목록")).toBeTruthy());
    fireEvent.click(screen.getByText("실시간"));
    await waitFor(() => expect(mockDocData).toHaveBeenLastCalledWith({ form: "f2", registration: "r2" }));
  });

  test("학기 자료가 화면보다 늦게 와도 학생을 찾는다", async () => {
    mockLocalRegs = undefined;
    const season = await show();
    season([kid("r1", "김별")]);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "김별" } });
    fireEvent.click(await screen.findByRole("option", { name: /김별/ }));
    await waitFor(() => expect(mockDocData).toHaveBeenLastCalledWith({ form: "f1", registration: "r1" }));
  });

  test("학부모: 자녀가 없는 학기에는 빈 양식 대신 자녀가 없다고 적는다", async () => {
    mockRole = "parent";
    mockIssue = { direct: true, print: true };
    const season = await show();
    await waitFor(() => expect(screen.getByTestId("paper").textContent).toBe("f1:자료"));
    expect(names()).toContain("인쇄");
    season([]);
    await waitFor(() => expect(screen.getByText("연결된 자녀가 없습니다.")).toBeTruthy());
    expect(screen.queryByTestId("paper")).toBeNull();
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  test("학기를 바꾸면 같은 학생의 그 학기 등록으로 바뀐다", async () => {
    accountLocal.setItem("docsStudentPickerRecent_bmrhs", JSON.stringify([{ uid: "u-r2" }]));
    const season = await show();
    fireEvent.click(screen.getByText("김솔"));
    await waitFor(() => expect(mockDocData).toHaveBeenLastCalledWith({ form: "f1", registration: "r2" }));
    season([{ ...kid("r9", "김솔"), user: "u-r2" }]);
    await waitFor(() => expect(mockDocData).toHaveBeenLastCalledWith({ form: "f1", registration: "r9" }));
    season([kid("r8", "김별")]);
    await waitFor(() => expect(screen.getByTestId("paper").textContent).toBe("f1:빈 양식"));
  });

  test("보관한 양식도 이 학생의 발급본이 있으면 고를 수 있고, 발급본만 보인다", async () => {
    mockManager = true;
    mockIssue = { direct: true, request: true };
    mockIssues.mockImplementation(async ({ registration }: any) => (registration === "r2" ? [{ form: "old", formTitle: "옛 성적표" }, { form: "f1", formTitle: "대시보드" }] : []));
    accountLocal.setItem("docsStudentPickerRecent_bmrhs", JSON.stringify([{ uid: "u-r2" }, { uid: "u-r1" }]));
    const season = await show();
    fireEvent.click(screen.getByText("김솔"));
    fireEvent.click(await screen.findByText("옛 성적표 (보관),"));
    await waitFor(() => expect(screen.getByText("발급본 목록")).toBeTruthy());
    expect(names()).not.toContain("발급");
    expect(names()).not.toContain("발급 신청");
    season([{ ...kid("r9", "김솔"), user: "u-r2" }]);
    await waitFor(() => expect(screen.getByTestId("paper").textContent).toBe("f1:자료"));
    expect(screen.queryByText(/보관/)).toBeNull();
  });

  test("발급 설정은 학교 관리자의 톱니 메뉴에만 있다", async () => {
    await show();
    fireEvent.click(screen.getByRole("button", { name: "설정" }));
    expect(screen.getByText("문서 관리")).toBeTruthy();
    expect(screen.queryByText("발급 설정")).toBeNull();
    expect(screen.queryByText("번호와 서명")).toBeNull();
  });

  test("학교 관리자는 톱니 메뉴에서 발급 설정을 연다", async () => {
    mockManager = true;
    await show();
    fireEvent.click(screen.getByRole("button", { name: "설정" }));
    fireEvent.click(screen.getByText("발급 설정"));
    expect(screen.getByText("발급 설정 창")).toBeTruthy();
  });

  test("번호와 서명도 학교 관리자의 톱니 메뉴에서 연다", async () => {
    mockManager = true;
    await show();
    fireEvent.click(screen.getByRole("button", { name: "설정" }));
    fireEvent.click(screen.getByText("번호와 서명"));
    expect(screen.getByText("번호와 서명 창")).toBeTruthy();
  });

  test("신청을 받지 않는 양식이라도 할 결재가 남아 있으면 결재 탭과 수를 보인다", async () => {
    mockTodo.mockResolvedValue([{}, {}]);
    await show();
    await waitFor(() => expect(names()).toContain("결재2"));
  });

  test("알림으로 들어오면 결재 수를 못 읽어도 결재 탭으로 연다", async () => {
    mockTodo.mockRejectedValue(new Error("x"));
    await show({ docTab: "appr" });
    expect(screen.getByText("결재 목록")).toBeTruthy();
  });

  test("주소로 들어오거나 보던 중에 바로가기를 눌러도 결재 탭이 열린다", async () => {
    const { unmount } = render(page(undefined, "#approvals"));
    expect(await screen.findByText("결재 목록")).toBeInTheDocument();
    unmount();
    await show();
    expect(screen.queryByText("결재 목록")).toBeNull();
    fireEvent.click(screen.getByText("결재 바로가기"));
    expect(await screen.findByText("결재 목록")).toBeInTheDocument();
  });

  test("학생: 본인 문서가 바로 열리고 검색·설정이 없다", async () => {
    mockRole = "student";
    localStorage.setItem("docsSelectedForms_bmrhs", JSON.stringify(["f2"]));
    await show();
    await waitFor(() => expect(mockDocData).toHaveBeenCalledWith({ form: "f1", registration: "me" }));
    await waitFor(() => expect(screen.getByTestId("paper").textContent).toBe("f1:자료"));
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(names()).toEqual(["인쇄"]);
    // 예전에 추려 둔 목록이 남아 있어도 풀 단추가 없으므로 모두 보인다.
    expect(screen.getByTestId("forms").textContent).toBe("대시보드,성적표,");
  });

  test("학생: 둘 다 열린 양식이면 탭이 생기고, 인쇄를 끈 양식이면 인쇄가 없다", async () => {
    mockRole = "student";
    mockIssue = { view: "both", print: false };
    await show();
    await waitFor(() => expect(screen.getByTestId("paper").textContent).toBe("f1:자료"));
    expect(names()).toEqual(["실시간", "발급본"]);
  });

  test("학생: 발급본만 열린 양식이면 실시간 자료를 부르지 않는다", async () => {
    mockRole = "student";
    mockIssue = { view: "issued" };
    await show();
    expect(screen.getByText("발급본 목록")).toBeTruthy();
    expect(mockDocData).not.toHaveBeenCalled();
  });

  test("학생: 볼 양식이 없으면 빈 고르는 칸과 인쇄를 두지 않는다", async () => {
    mockRole = "student";
    mockForms = [];
    await show();
    expect(screen.getByText("조회 가능한 문서가 없습니다.")).toBeTruthy();
    expect(screen.queryByTestId("forms")).toBeNull();
    expect(screen.queryByRole("button", { name: "인쇄" })).toBeNull();
  });

  test("학부모: 첫 자녀로 열고 자녀 단추로 바꾼다", async () => {
    mockRole = "parent";
    await show();
    await waitFor(() => expect(mockDocData).toHaveBeenLastCalledWith({ form: "f1", registration: "r1" }));
    fireEvent.click(screen.getByRole("button", { name: "김솔" }));
    await waitFor(() => expect(mockDocData).toHaveBeenLastCalledWith({ form: "f1", registration: "r2" }));
  });

  test("학부모: 학기 자료가 늦게 와도 첫 자녀로 열고, 그 전에는 자녀가 없다고 하지 않는다", async () => {
    mockRole = "parent";
    mockLocalRegs = undefined;
    const { rerender } = render(page());
    await act(async () => undefined);
    expect(screen.queryByText("연결된 자녀가 없습니다.")).toBeNull();
    expect(screen.getByText("불러오는 중")).toBeTruthy();
    mockLocalRegs = [kid("r1", "김별")];
    rerender(page());
    await waitFor(() => expect(mockDocData).toHaveBeenLastCalledWith({ form: "f1", registration: "r1" }));
  });

  test("학부모: 자녀가 한 명이면 자녀 단추가 없다", async () => {
    mockRole = "parent";
    mockLocalRegs = [kid("r1", "김별")];
    await show();
    await waitFor(() => expect(mockDocData).toHaveBeenCalled());
    await waitFor(() => expect(names()).toEqual(["인쇄"]));
  });
});
