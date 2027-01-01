import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import ApprovalList from "./ApprovalList";
import IssueList from "./IssueList";

const mockApi = {
  RDocIssues: jest.fn(),
  RDocRequests: jest.fn(),
  RDocIssue: jest.fn(),
  RDocRequestPreview: jest.fn(),
  UDocRequestApproval: jest.fn(),
  UDocRequestCancel: jest.fn(),
  CDocRequestIssue: jest.fn(),
  CReissue: jest.fn(),
  URevokeIssue: jest.fn(),
};
jest.mock("hooks/useDocIssueAPI", () => ({
  __esModule: true,
  default: () => mockApi,
}));
let mockFormArchive: object[] = [];
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentSchool: { formArchive: mockFormArchive } }),
}));
jest.mock("hooks/useAPIv2", () => ({ ALERT_ERROR: jest.fn() }));
jest.mock("editor/EditorParser", () => ({
  __esModule: true,
  default: ({ data }: { data: { title?: string } }) => (
    <div data-testid="paper">{data?.title}</div>
  ),
}));
jest.mock("components/loading/Loading", () => ({
  __esModule: true,
  default: () => <div>불러오는 중</div>,
}));

const target = {
  registration: "r1",
  user: "u1",
  userId: "020101",
  userName: "김하늘",
  grade: "2",
};
const issue = (
  no: string,
  edition: number,
  status: "issued" | "replaced" | "revoked"
) => ({
  _id: `i${edition}`,
  form: "f1",
  formTitle: "방과후 신청 확인서",
  no,
  edition,
  target,
  from: { kind: "direct" as const },
  status,
  issuedAt: "2026-12-21T03:00:00.000Z",
  changed: false,
});
const approval = (reason?: string) => ({
  steps: [{ label: "담임", status: reason ? "rejected" : "pending" }],
  currentStep: 0,
  overallStatus: reason ? "rejected" : "pending",
  reason,
});
const request = (
  id: string,
  status: "pending" | "rejected",
  extra: object = {}
) => ({
  _id: id,
  form: "f1",
  formTitle: "방과후 신청 확인서",
  requester: { userId: "020101", userName: "김하늘" },
  target,
  purpose: "",
  approval: approval(
    status === "rejected" ? "보호자 확인란 비어 있음" : undefined
  ),
  status,
  createdAt: "2026-12-22T03:00:00.000Z",
  updatedAt: "2026-12-22T03:00:00.000Z",
  ...extra,
});

beforeEach(() => {
  Object.values(mockApi).forEach((fn) => fn.mockReset());
  mockApi.RDocIssue.mockImplementation(async (id: string) => ({
    render: { form: { title: `종이 ${id}` }, dbData: {}, filled: {} },
  }));
  mockApi.RDocRequestPreview.mockImplementation(async (id: string) => ({
    form: { title: `미리보기 ${id}` },
    dbData: {},
  }));
});

describe("학교가 AI에 보내지 않기로 한 기록 항목이 든 문서", () => {
  const form = { title: "생활기록부", data: [{ data: { dataRepeat: { by: "s//archive//상담 기록" } } }] };
  // eslint-disable-next-line testing-library/no-node-access
  const skipped = () => screen.getByTestId("paper").closest("[data-alter-skip]") !== null;
  const issued = () => (
    <IssueList formId="f1" registration="r1" staff manager canReissue me="teacher" refreshKey={0} />
  );
  const approvals = () => <ApprovalList school="s1" onCount={jest.fn()} />;

  beforeEach(() => {
    mockApi.RDocIssues.mockResolvedValue([issue("2026-0001", 1, "issued")]);
    mockApi.RDocIssue.mockResolvedValue({ render: { form, dbData: {}, filled: {} } });
    mockApi.RDocRequestPreview.mockResolvedValue({ form, dbData: {}, filled: {} });
  });
  afterEach(() => {
    mockFormArchive = [];
  });

  test.each([
    ["발급본", issued, []],
    ["결재할 문서", approvals, [request("q1", "pending")]],
  ])("%s은 막은 때만 Alter가 읽지 않는다", async (_name, view, requests) => {
    mockApi.RDocRequests.mockResolvedValue(requests);
    const { unmount } = render(view());
    await screen.findByTestId("paper");
    expect(skipped()).toBe(false);
    unmount();

    mockFormArchive = [{ label: "상담 기록", keepFromAi: true }];
    render(view());
    await screen.findByTestId("paper");
    expect(skipped()).toBe(true);
  });
});

describe("IssueList", () => {
  const mount = (props: Partial<Parameters<typeof IssueList>[0]> = {}) =>
    render(
      <IssueList
        formId="f1"
        registration="r1"
        staff
        manager
        canReissue
        me="teacher"
        refreshKey={0}
        {...props}
      />
    );

  test("신청과 발급본을 묶어 보이고, 가장 위 발급본을 오른쪽에 연다", async () => {
    mockApi.RDocIssues.mockResolvedValue([
      issue("2026-0003", 3, "issued"),
      issue("2026-0002", 2, "replaced"),
      issue("2026-0001", 1, "revoked"),
    ]);
    mockApi.RDocRequests.mockResolvedValue([request("q1", "rejected")]);
    mount();

    expect(await screen.findByText("신청 1")).toBeTruthy();
    expect(screen.getByText("발급본 3")).toBeTruthy();
    expect(screen.getByText(/보호자 확인란 비어 있음/)).toBeTruthy();
    expect((await screen.findByTestId("paper")).textContent).toBe("종이 i3");
    expect(
      screen
        .getByRole("button", { name: /제 2026-0003 호/ })
        .getAttribute("aria-pressed")
    ).toBe("true");
  });

  test("발급본이 펼쳐지면 알리고, 없으면 알리지 않는다(인쇄 단추)", async () => {
    const onShown = jest.fn();
    mockApi.RDocRequests.mockResolvedValue([]);
    mockApi.RDocIssues.mockResolvedValue([]);
    const { unmount } = mount({ onShown });
    await screen.findByText("발급본이 없습니다.");
    expect(onShown).not.toHaveBeenCalledWith(true);
    unmount();

    mockApi.RDocIssues.mockResolvedValue([issue("2026-0001", 1, "issued")]);
    mount({ onShown });
    await screen.findByTestId("paper");
    expect(onShown).toHaveBeenLastCalledWith(true);
  });

  test("줄을 누르면 그 발급본이 열린다", async () => {
    mockApi.RDocIssues.mockResolvedValue([
      issue("2026-0003", 3, "issued"),
      issue("2026-0002", 2, "replaced"),
    ]);
    mockApi.RDocRequests.mockResolvedValue([]);
    mount();

    fireEvent.click(
      await screen.findByRole("button", { name: /제 2026-0002 호/ })
    );
    await waitFor(() =>
      expect(screen.getByTestId("paper").textContent).toBe("종이 i2")
    );
  });

  test("문서에 하는 일은 문서 위 줄에 있고, 상태에 맞는 것만 나온다", async () => {
    mockApi.RDocIssues.mockResolvedValue([
      issue("2026-0003", 3, "issued"),
      issue("2026-0001", 1, "revoked"),
    ]);
    mockApi.RDocRequests.mockResolvedValue([]);
    mount();

    expect(await screen.findByRole("button", { name: "재발급" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "발급 취소" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /제 2026-0001 호/ }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "재발급" })).toBeNull()
    );
    expect(screen.queryByRole("button", { name: "발급 취소" })).toBeNull();
  });

  test("학생에게는 재발급·발급 취소가 없다", async () => {
    mockApi.RDocIssues.mockResolvedValue([issue("2026-0003", 3, "issued")]);
    mockApi.RDocRequests.mockResolvedValue([]);
    mount({ staff: false, manager: false, canReissue: false });

    await screen.findByTestId("paper");
    expect(screen.queryByRole("button", { name: "재발급" })).toBeNull();
    expect(screen.queryByRole("button", { name: "발급 취소" })).toBeNull();
  });

  test("내가 낸, 아직 아무도 결재하지 않은 신청은 취소할 수 있다", async () => {
    mockApi.RDocIssues.mockResolvedValue([]);
    mockApi.RDocRequests.mockResolvedValue([
      request("q1", "pending", { requester: { userId: "me", userName: "나" } }),
    ]);
    mockApi.UDocRequestCancel.mockResolvedValue({});
    mount({ staff: false, manager: false, me: "me" });

    const cancel = await screen.findByRole("button", { name: "신청 취소" });
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(cancel);
    expect(mockApi.UDocRequestCancel).not.toHaveBeenCalled(); // 먼저 묻는다
    confirm.mockReturnValue(true);
    await act(async () => {
      fireEvent.click(cancel);
    });
    expect(mockApi.UDocRequestCancel).toHaveBeenCalledWith("q1");
    confirm.mockRestore();
  });

  test("아무것도 없으면 그렇게 알린다", async () => {
    mockApi.RDocIssues.mockResolvedValue([]);
    mockApi.RDocRequests.mockResolvedValue([]);
    mount();
    expect(await screen.findByText("발급본이 없습니다.")).toBeTruthy();
  });
});

describe("ApprovalList", () => {
  const onCount = jest.fn();
  const mount = () => render(<ApprovalList school="s1" onCount={onCount} />);
  const second = request("q2", "pending", {
    target: { ...target, userName: "이바다", grade: "1" },
    formTitle: "재학증명서",
    purpose: "제출용",
  });

  beforeEach(() => onCount.mockReset());

  test("첫 신청을 오른쪽에 열고, 줄을 누르면 바꾼다", async () => {
    mockApi.RDocRequests.mockResolvedValue([request("q1", "pending"), second]);
    mount();

    expect((await screen.findByTestId("paper")).textContent).toBe(
      "미리보기 q1"
    );
    expect(onCount).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByRole("button", { name: /이바다/ }));
    await waitFor(() =>
      expect(screen.getByTestId("paper").textContent).toBe("미리보기 q2")
    );
    expect(screen.getByText("이바다 · 재학증명서")).toBeTruthy();
  });

  test("승인하면 서버에 알리고 다음 신청을 연다", async () => {
    mockApi.RDocRequests.mockResolvedValueOnce([
      request("q1", "pending"),
      second,
    ]).mockResolvedValue([second]);
    mockApi.UDocRequestApproval.mockResolvedValue({ issued: false });
    mount();

    await screen.findByTestId("paper");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "승인" }));
    });
    expect(mockApi.UDocRequestApproval).toHaveBeenCalledWith("q1", {
      status: "approved",
      reason: undefined,
    });
    await waitFor(() =>
      expect(screen.getByTestId("paper").textContent).toBe("미리보기 q2")
    );
  });

  test("반려는 사유를 적어야 보낼 수 있다", async () => {
    mockApi.RDocRequests.mockResolvedValue([request("q1", "pending")]);
    mockApi.UDocRequestApproval.mockResolvedValue({ issued: false });
    mount();

    await screen.findByTestId("paper");
    fireEvent.click(screen.getByRole("button", { name: "반려" }));
    const send = screen
      .getAllByRole("button", { name: "반려" })
      .pop() as HTMLButtonElement;
    expect(send.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("사유"), {
      target: { value: "보호자 확인 필요" },
    });
    await act(async () => {
      fireEvent.click(send);
    });
    expect(mockApi.UDocRequestApproval).toHaveBeenCalledWith("q1", {
      status: "rejected",
      reason: "보호자 확인 필요",
    });
  });

  test("결재할 것이 없으면 그렇게 알린다", async () => {
    mockApi.RDocRequests.mockResolvedValue([]);
    mount();
    expect(await screen.findByText("결재할 신청이 없습니다.")).toBeTruthy();
  });
});
