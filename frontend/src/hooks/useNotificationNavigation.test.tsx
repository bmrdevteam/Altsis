/**
 * 알림을 눌렀을 때 갈 곳. 종 메뉴와 일정 패널이 이 훅 하나를 같이 쓴다.
 * Alter 예약·이벤트 알림은 화면을 옮기지 않고 그 대화를 연다.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TNotificationReceived } from "types/notification";
import useNotificationNavigation, {
  isNavigableNotification,
} from "./useNotificationNavigation";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockNavigate = jest.fn();
const mockOpenAlterConversation = jest.fn();
const mockPost = jest.fn();
const mockAlertError = jest.fn();

jest.mock("hooks/useAppNavigate", () => ({
  useAppNavigate: () => mockNavigate,
}));

jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ PostAPI: { RPost: mockPost }, EnrollmentAPI: {}, AltSheetRowAPI: {} }),
  ALERT_ERROR: (err: unknown) => mockAlertError(err),
}));

const mockRequest = jest.fn();
jest.mock("hooks/useDocIssueAPI", () => ({
  __esModule: true,
  default: () => ({ RDocRequest: mockRequest }),
}));

jest.mock("contexts/alterContext", () => ({
  useAlter: () => ({ openAlterConversation: mockOpenAlterConversation }),
}));

const notificationOf = (
  relatedEntity?: { type: string; id: string }
): TNotificationReceived =>
  ({ _id: "n1", relatedEntity } as unknown as TNotificationReceived);

let go: (notification: TNotificationReceived) => Promise<void>;
let root: Root;
let container: HTMLDivElement;

const Probe = () => {
  go = useNotificationNavigation();
  return null;
};

beforeEach(() => {
  mockNavigate.mockClear();
  mockOpenAlterConversation.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  // root.render는 React의 것이라 Testing Library 규칙(no-unnecessary-act)이 잘못 잡는다.
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => {
    root.render(<Probe />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("useNotificationNavigation", () => {
  test("Alter 대화 알림은 누를 수 있는 알림이다", () => {
    expect(
      isNavigableNotification(notificationOf({ type: "alterConversation", id: "c1" }))
    ).toBe(true);
    expect(isNavigableNotification(notificationOf({ type: "unknown", id: "x" }))).toBe(false);
    expect(isNavigableNotification(notificationOf())).toBe(false);
  });

  test("Alter 대화 알림은 화면을 옮기지 않고 그 대화를 연다", async () => {
    await act(async () => {
      await go(notificationOf({ type: "alterConversation", id: "c1" }));
    });
    expect(mockOpenAlterConversation).toHaveBeenCalledWith("c1");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("문서 결과 알림은 그 양식과 학생의 발급본으로 간다(#2368)", async () => {
    mockRequest.mockResolvedValueOnce({ form: "f1", target: { user: "u1" } });
    await act(async () => {
      await go(notificationOf({ type: "docRequest", id: "q1" }));
    });
    expect(mockRequest).toHaveBeenCalledWith("q1");
    expect(mockNavigate).toHaveBeenLastCalledWith("/docs", { state: { docTab: "issued", docForm: "f1", docStudent: "u1" } });

    mockRequest.mockRejectedValueOnce(new Error("없음"));
    await act(async () => {
      await go(notificationOf({ type: "docRequest", id: "q2" }));
    });
    expect(mockNavigate).toHaveBeenLastCalledWith("/docs", { state: { docTab: "issued" } });
  });

  test("지워진 글의 알림은 까닭을 알린 뒤 보드 목록으로 간다", async () => {
    const alerted = jest.spyOn(window, "alert").mockImplementation(() => undefined);
    const open = () => act(async () => go(notificationOf({ type: "post", id: "p1" })));
    mockPost.mockRejectedValueOnce({ response: { status: 404, data: { message: "POST_NOT_FOUND" } } });
    await open();
    expect(alerted).toHaveBeenCalledWith("지워졌거나 볼 수 없는 것입니다.");
    expect(mockAlertError).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenLastCalledWith("/boards");

    const offline = new Error("Network Error");
    mockPost.mockRejectedValueOnce(offline);
    await open();
    expect(alerted).toHaveBeenCalledTimes(1);
    expect(mockAlertError).toHaveBeenCalledWith(offline);
    alerted.mockRestore();
  });

  test("보드 알림은 그 보드로 가고 Alter를 열지 않는다", async () => {
    await act(async () => {
      await go(notificationOf({ type: "board", id: "b1" }));
    });
    expect(mockNavigate).toHaveBeenCalledWith("/boards/b1");
    expect(mockOpenAlterConversation).not.toHaveBeenCalled();
  });
});
