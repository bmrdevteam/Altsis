/** 켜고 끄는 줄: 바로 저장하고 「되돌리기」로 물린다. 되돌릴 수 없는 끄기만 먼저 묻는다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import i18n from "i18n";
import { UNDO_TOAST_MS } from "components/undoToast/useUndoToast";
import FeatureSwitches from "./FeatureSwitches";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn() }));
const { ALERT_ERROR } = jest.requireMock("hooks/useAPIv2");

const save = jest.fn();
const Page = ({ confirmOff, blocked, start = true }: { confirmOff?: string; blocked?: string; start?: boolean }) => {
  const [on, setOn] = useState(start);
  return (
    <FeatureSwitches
      features={[
        {
          key: "chat",
          label: "Chat",
          icon: "chat",
          tone: "blue",
          on,
          confirmOff,
          blocked,
          save: async (next) => {
            await save(next);
            setOn(next);
          },
        },
      ]}
    />
  );
};
const toggle = () => screen.getByLabelText("Chat") as HTMLInputElement;
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const undoName = i18n.t("common:action.undo");

beforeEach(() => {
  save.mockReset().mockResolvedValue(undefined);
  ALERT_ERROR.mockReset();
  window.confirm = jest.fn(() => false);
});

test("끄면 묻지 않고 저장하고, 「되돌리기」를 누르면 다시 켠다", async () => {
  render(<Page />);
  await click(toggle());
  expect(window.confirm).not.toHaveBeenCalled();
  expect(toggle().checked).toBe(false);
  expect(screen.getByRole("status").textContent).toContain(i18n.t("common:feature.off", { name: "Chat" }));

  await click(screen.getByRole("button", { name: undoName }));
  expect(save.mock.calls).toEqual([[false], [true]]);
  expect(toggle().checked).toBe(true);
  // 되돌린 알림에는 다시 되돌리기가 없다
  expect(screen.queryByRole("button", { name: undoName })).toBeNull();
});

test("알림은 잠시 뒤 사라진다", async () => {
  jest.useFakeTimers();
  render(<Page />);
  await click(toggle());
  act(() => void jest.advanceTimersByTime(UNDO_TOAST_MS));
  expect(screen.getByRole("status").textContent).toBe("");
  jest.useRealTimers();
});

test("되돌릴 수 없는 끄기는 먼저 묻고, 취소하면 그대로다", async () => {
  render(<Page confirmOff="끌까요?" />);
  await click(toggle());
  expect(window.confirm).toHaveBeenCalledWith("끌까요?");
  expect(save).not.toHaveBeenCalled();

  (window.confirm as jest.Mock).mockReturnValue(true);
  await click(toggle());
  expect(save).toHaveBeenCalledWith(false);
  expect(screen.queryByRole("button", { name: undoName })).toBeNull();
});

test("켤 수 없는 기능은 꺼진 채 까닭을 보이고, 켜져 있으면 끌 수는 있다", () => {
  const { unmount } = render(<Page blocked="플랜 꺼짐" start={false} />);
  expect(toggle().disabled).toBe(true);
  expect(screen.getByText("플랜 꺼짐")).toBeTruthy();
  unmount();
  render(<Page blocked="플랜 꺼짐" />);
  expect(toggle().disabled).toBe(false);
});

test("저장하지 못하면 스위치가 그대로고 알린다", async () => {
  save.mockRejectedValue(new Error("fail"));
  render(<Page />);
  await click(toggle());
  expect(toggle().checked).toBe(true);
  expect(ALERT_ERROR).toHaveBeenCalled();
});
