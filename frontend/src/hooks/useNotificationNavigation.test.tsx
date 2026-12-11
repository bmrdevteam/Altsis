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

jest.mock("hooks/useAppNavigate", () => ({
  useAppNavigate: () => mockNavigate,
}));

jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ PostAPI: {}, EnrollmentAPI: {}, AltSheetRowAPI: {} }),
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

  test("보드 알림은 그 보드로 가고 Alter를 열지 않는다", async () => {
    await act(async () => {
      await go(notificationOf({ type: "board", id: "b1" }));
    });
    expect(mockNavigate).toHaveBeenCalledWith("/boards/b1");
    expect(mockOpenAlterConversation).not.toHaveBeenCalled();
  });
});
