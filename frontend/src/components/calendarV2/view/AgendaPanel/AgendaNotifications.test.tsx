import { act, render, screen } from "@testing-library/react";
import AgendaNotifications from "./AgendaNotifications";

let mockReply: { resolve: (v: any) => void; reject: (e: any) => void };
jest.mock("contexts/authContext", () => {
  const auth = { currentUser: { _id: "u1" } };
  return { useAuth: () => auth };
});
jest.mock("hooks/useNotificationNavigation", () => ({
  __esModule: true,
  default: () => jest.fn(),
  isNavigableNotification: () => true,
}));
jest.mock("hooks/useNoticeSuggestions", () => ({ __esModule: true, default: () => ({ suggestions: {}, start: jest.fn(), busyId: "" }) }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({
    NotificationAPI: {
      RNotifications: () =>
        new Promise((resolve, reject) => {
          mockReply = { resolve, reject };
        }),
    },
  }),
  ALERT_ERROR: jest.fn(),
}));

const none = () => screen.queryByText("새 알림이 없어요");

test("다 불러온 뒤에야 새 알림이 없다고 말한다", async () => {
  render(<AgendaNotifications />);
  expect(none()).toBeNull();
  await act(async () => mockReply.resolve({ notifications: [] }));
  expect(none()).toBeInTheDocument();
});

test("불러오지 못했으면 없다고 말하지 않는다", async () => {
  render(<AgendaNotifications />);
  await act(async () => mockReply.reject(new Error("offline")));
  expect(none()).toBeNull();
});
