/** 답이 오면 「작성하는 중」이 바로 사라지고, 앞 대화는 그대로 있다. */
import "i18n";
import { act, fireEvent, render, screen } from "@testing-library/react";
import FormAiChatField from "./FormAiChatField";

const line = (id: string, senderType: string, content: string) => ({ _id: id, senderType, senderName: "", content, createdAt: "2027-01-01T00:00:00.000Z" });
const before = [line("1", "student", "첫 질문"), line("2", "ai", "첫 답")];
let mockReads: ((value: unknown) => void)[] = [];
let mockAnswer: (value: unknown) => void = () => {};

jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { _id: "u1" }, currentSchool: { _id: "s" } }) }));
jest.mock("components/drive/attach/useDriveAttach", () => ({ __esModule: true, default: () => ({ available: false, open: jest.fn(), dialog: null }) }));
jest.mock("components/markdown", () => ({ DocumentView: () => null }));
jest.mock("components/ai/StudentAiCare", () => ({ __esModule: true, default: () => null }));
jest.mock("layout/navbar/alterUi", () => ({ AlterAssistantBody: ({ content }: any) => <p>{content}</p> }));
jest.mock("hooks/useAPIv2", () => {
  const api = {
    AIAPI: { RMyAiUsage: () => new Promise(() => {}) },
    AltFormAPI: {
      RFormAiChatMessages: () => new Promise((resolve) => mockReads.push(resolve)),
      CFormAiChatMessage: () => new Promise((resolve) => (mockAnswer = resolve)),
    },
  };
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});

test("답을 받은 뒤 대화를 다시 읽는 동안 작성 중 표시가 남지 않는다", async () => {
  Element.prototype.scrollTo = jest.fn() as any;
  const field: any = { _id: "f1", type: "aiChat", label: "챗봇" };
  const value = { sessionId: "c1", studentMessageCount: 1, aiMessageCount: 1, messageCount: 2, kind: "aiChat" };
  const ui = <FormAiChatField formId="form1" field={field} value={value} sessionId="c1" disabled={false} />;
  render(ui);
  await act(async () => mockReads[0]({ messages: before }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "둘째 질문" } });
  await act(async () => void fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" }));
  expect(screen.getByText(/작성하는 중/)).toBeInTheDocument();
  await act(async () => mockAnswer({ messages: [line("3", "student", "둘째 질문"), line("4", "ai", "둘째 답")], session: { _id: "c1" } }));
  expect(mockReads).toHaveLength(2); // 아직 다시 읽는 중
  expect(screen.queryByText(/작성하는 중/)).toBeNull();
  expect(screen.getByText("둘째 답")).toBeInTheDocument();
  expect(screen.getByText("첫 답")).toBeInTheDocument();
});
