import { renderHook } from "@testing-library/react";
import type { ChatMessage } from "./chatMessage";
import useOpenScreen, { openNow } from "./useOpenScreen";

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
    const { rerender } = renderHook((props: { pageType?: string; isWorking: boolean }) => useOpenScreen({ ...props, last, go, arrive }), { initialProps: { pageType: "calendar", isWorking: true } as { pageType?: string; isWorking: boolean } });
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
});
