import { renderHook } from "@testing-library/react";
import type { ChatMessage } from "./chatMessage";
import useLeaveGuard from "hooks/useLeaveGuard";
import useOpenScreen, { heldText, openNow } from "./useOpenScreen";

const open = { path: "/courses/design", pageType: "syllabus-edit", skill: "syllabus-draft", ask: "" };
const reply = (over: Partial<ChatMessage> = {}) => ({ id: "a-1", role: "assistant", content: "", open, ...over }) as ChatMessage;

describe("일하는 화면으로 옮겨 그 화면의 스킬을 켠다", () => {
  it("방금 받은 답만 화면을 옮긴다", () => {
    expect(openNow(reply())).toEqual(open);
    expect(openNow(reply({ id: "665f00000000000000000001" }))).toBeNull();
    expect(openNow(reply({ open: { ...open, path: "//evil.example" } }))).toBeNull();
    expect(openNow(reply({ open: null }))).toBeNull();
  });

  it("한 번 옮기고, 도착하면 한 번만 켠다", () => {
    const go = jest.fn();
    const arrive = jest.fn();
    const last = reply();
    const { rerender } = renderHook((props: { pageType?: string; isWorking: boolean }) => useOpenScreen({ ...props, last, go, hold: jest.fn(), arrive }), { initialProps: { pageType: "calendar", isWorking: true } as { pageType?: string; isWorking: boolean } });
    expect(go).not.toHaveBeenCalled();
    rerender({ pageType: "calendar", isWorking: false });
    rerender({ pageType: undefined, isWorking: false });
    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith("/courses/design");
    expect(arrive).not.toHaveBeenCalled();
    rerender({ pageType: "syllabus-edit", isWorking: false });
    rerender({ pageType: "calendar", isWorking: false });
    rerender({ pageType: "syllabus-edit", isWorking: false });
    expect(arrive).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("쓰던 글이 있으면 옮기지 않고 알린다. 사용자가 옮겨 가면 그때 켠다", () => {
    const [go, hold, arrive] = [jest.fn(), jest.fn(), jest.fn()];
    const guard = renderHook(() => useLeaveGuard(() => true));
    const { rerender } = renderHook(({ pageType }) => useOpenScreen({ last: reply(), isWorking: false, pageType, go, hold, arrive }), { initialProps: { pageType: "calendar" } });
    expect([go.mock.calls.length, hold.mock.calls]).toEqual([0, [["a-1"]]]);
    guard.unmount();
    rerender({ pageType: "syllabus-edit" });
    expect(arrive).toHaveBeenCalledTimes(1);
  });

  it("옮기지 않아도 가는 길을 적은 답은 남는다", () => {
    expect(heldText("알림", { path: "/boards", pageType: "asked", skill: "", ask: "" }, "**보드**에서 엽니다.")).toBe("알림\n\n**보드**에서 엽니다.");
    expect(heldText("알림", { path: "/courses/design", pageType: "syllabus-edit", skill: "syllabus-draft", ask: "" }, "열었습니다.")).toBe("알림");
  });

  it("켤 스킬이 없는 화면(「출석부 화면 열어 줘」)은 한 번 옮기고 끝낸다", () => {
    const [go, arrive] = [jest.fn(), jest.fn()];
    const last = reply({ open: { path: "/boards#materials", pageType: "asked", skill: "", ask: "" } });
    const { rerender } = renderHook(({ pageType }) => useOpenScreen({ last, isWorking: false, pageType, go, hold: jest.fn(), arrive }), { initialProps: { pageType: "calendar" as string | undefined } });
    rerender({ pageType: undefined });
    rerender({ pageType: "board" });
    expect(go.mock.calls).toEqual([["/boards#materials"]]);
    expect(arrive).not.toHaveBeenCalled();
  });
});
