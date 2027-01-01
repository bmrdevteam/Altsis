/** 결재 창: 출력 양식이 있는 활동은 문서가 먼저 보이고 단추가 문서 위에 있다. 없는 활동은 전과 같다. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PendingApprovalsPanel from "../PendingApprovalsPanel";

const mockUpdate = jest.fn();
const mockItem = (formId: string) => ({
  rowId: `row-${formId}`,
  formId,
  formTitle: formId === "with" ? "지출 품의" : "옛 활동",
  fieldId: "a",
  fieldLabel: "결재",
  respondentName: "박준호",
  approval: { version: 2, currentStep: 0, overallStatus: "pending", currentApproverUserId: "me", steps: [{ order: 0, label: "부장", mode: "pick", status: "pending", approver: { userId: "me", userName: "김서연" } }] },
  rowData: { t: "비커 구입" },
  fields: [
    { _id: "t", label: "제목", type: "text" },
    { _id: "a", label: "결재", type: "approval" },
  ],
});

jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({
    FileAPI: {},
    AltSheetRowAPI: {
      RAltSheetRowPendingApprovals: async () => ({ items: [mockItem("with"), mockItem("without")], outgoing: [], outputs: { with: { content: '<p>문서 <span data-output="field:t">제목</span></p>' } }, count: 2 }),
      UAltSheetRow: async (input: unknown) => mockUpdate(input),
    },
  }),
}));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { userId: "me" }, currentSchool: { schoolName: "데모학교" } }) }));
jest.mock("components/markdown", () => ({ DocumentView: () => null, MarkdownWysiwygView: ({ content }: { content: string }) => <div data-testid="paper" dangerouslySetInnerHTML={{ __html: content }} /> }));

const open = async (title: string) => {
  render(
    <MemoryRouter>
      <PendingApprovalsPanel boardId="b" />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByText(new RegExp(title)));
  return waitFor(() => document.querySelector("[data-editor-popup]") as HTMLElement);
};

test("문서가 먼저 보이고, 「답」으로 바꿔 볼 수 있다. 승인 단추는 하나이고 문서보다 앞에 있다", async () => {
  const popup = within(await open("지출 품의"));
  const paper = popup.getByTestId("paper");
  expect(paper.textContent).toBe("문서 비커 구입");
  const [approve, ...others] = popup.getAllByRole("button", { name: "승인" });
  expect(others).toHaveLength(0);
  expect(approve.compareDocumentPosition(paper) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(popup.getByRole("button", { name: "답" }));
  expect(popup.queryByTestId("paper")).toBeNull();
  expect(popup.getByText("비커 구입")).toBeTruthy();
  fireEvent.click(approve);
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ params: { _id: "row-with" }, data: { data: { a: { status: "approved", reason: "" } } } }));
});

test("출력 양식이 없으면 답이 보이고, 단추는 창 아래에 그대로 있다", async () => {
  const popup = within(await open("옛 활동"));
  expect(popup.queryByTestId("paper")).toBeNull();
  expect(popup.queryByRole("button", { name: "문서" })).toBeNull();
  const answer = popup.getByText("비커 구입");
  expect(popup.getByRole("button", { name: "승인" }).compareDocumentPosition(answer) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  expect(popup.getByText("닫기")).toBeTruthy();
});

describe("결재 창만 띄우기(보드에 들어갈 수 없는 결재자)", () => {
  const openOnly = (rowId: string, onPopupClosed: jest.Mock) =>
    render(
      <MemoryRouter>
        <PendingApprovalsPanel boardId="b" openRowId={rowId} onlyPopup onPopupClosed={onPopupClosed} />
      </MemoryRouter>,
    );

  test("그 응답만 열리고, 보드로 가는 「수정」은 없고, 승인하면 창이 닫힌 것을 알린다", async () => {
    const onPopupClosed = jest.fn();
    openOnly("row-with", onPopupClosed);
    fireEvent.click(await screen.findByRole("button", { name: "승인" }));
    expect(screen.queryByText("옛 활동")).toBeNull();
    expect(screen.queryByRole("button", { name: "수정" })).toBeNull();
    await waitFor(() => expect(onPopupClosed).toHaveBeenCalledWith(true));
    expect(onPopupClosed).toHaveBeenCalledTimes(1);
  });

  test("이미 끝났거나 내 차례가 아니면 열지 않고 알린다", async () => {
    const onPopupClosed = jest.fn();
    openOnly("row-gone", onPopupClosed);
    await waitFor(() => expect(onPopupClosed).toHaveBeenCalledWith(false));
  });
});
