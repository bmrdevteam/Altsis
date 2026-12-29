import { act, renderHook } from "@testing-library/react";
import { removeEditorDraft, useEditorDraft } from "./useEditorDraft";

const KEY = "editor-draft-b1-p1";
const draft = (content: string) => ({ content, savedAt: Date.now() });
const read = (key: string) => JSON.parse(localStorage.getItem(key) || "null");

describe("#2483 임시글", () => {
  beforeEach(() => {
    localStorage.clear();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  const open = (content: () => string) => {
    const hook = renderHook(() => useEditorDraft("b1-p1"));
    act(() => hook.result.current.startAutoSave(() => draft(content())));
    return hook;
  };

  test("고치지 않으면 30초가 지나도 임시글을 남기지 않는다", () => {
    open(() => "저장된 글");
    act(() => jest.advanceTimersByTime(31_000));
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  test("고르기 전에는 남은 임시글을 덮지 않고, 새로 쓴 글은 따로 둔다", () => {
    localStorage.setItem(KEY, JSON.stringify(draft("새 문장이 든 임시글")));
    const hook = open(() => "저장된 글과 고친 글");
    expect(hook.result.current.hasDraft).toBe(true);
    act(() => hook.result.current.markEdited());
    act(() => jest.advanceTimersByTime(31_000));
    expect(read(KEY).content).toBe("새 문장이 든 임시글");
    expect(read(`${KEY}:next`).content).toBe("저장된 글과 고친 글");
    // 버리면 따로 둔 글이 다음 임시글로 보인다
    act(() => hook.result.current.dismissDraft());
    expect(hook.result.current.hasDraft).toBe(true);
    expect(hook.result.current.draftData?.content).toBe("저장된 글과 고친 글");
  });

  test("복원하면 그 임시글이 남고 그 뒤 고친 글이 그 자리에 쌓인다", () => {
    localStorage.setItem(KEY, JSON.stringify(draft("임시글")));
    let text = "저장된 글";
    const hook = open(() => text);
    let restored: any;
    act(() => {
      restored = hook.result.current.restoreDraft();
    });
    expect(restored.content).toBe("임시글");
    expect(read(KEY).content).toBe("임시글");
    text = "임시글에 더 쓴 글";
    act(() => hook.result.current.markEdited());
    act(() => jest.advanceTimersByTime(31_000));
    expect(read(KEY).content).toBe("임시글에 더 쓴 글");
  });

  test("저장한 뒤 두 자리를 모두 지운다", () => {
    localStorage.setItem(KEY, JSON.stringify(draft("가")));
    localStorage.setItem(`${KEY}:next`, JSON.stringify(draft("나")));
    removeEditorDraft("b1-p1");
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(localStorage.getItem(`${KEY}:next`)).toBeNull();
  });

  test("저장한 뒤에는 다시 고칠 때까지 임시글을 남기지 않는다", () => {
    let text = "고친 글";
    const hook = open(() => text);
    act(() => hook.result.current.markEdited());
    act(() => removeEditorDraft("b1-p1"));
    act(() => jest.advanceTimersByTime(31_000));
    expect(localStorage.getItem(KEY)).toBeNull();
    text = "저장 뒤 더 고친 글";
    act(() => hook.result.current.markEdited());
    act(() => jest.advanceTimersByTime(31_000));
    expect(read(KEY).content).toBe("저장 뒤 더 고친 글");
  });

  test("기한이 지난 임시글은 누구 것이든 치우고, 화면을 가리면 바로 남긴다", () => {
    const old = { content: "지난 글", savedAt: Date.now() - 8 * 24 * 60 * 60 * 1000 };
    localStorage.setItem("editor-draft-u9-b9-new", JSON.stringify(old));
    localStorage.setItem("editor-draft-u9-b9-p2", JSON.stringify(draft("남의 새 글")));
    const hook = open(() => "고친 글");
    expect(localStorage.getItem("editor-draft-u9-b9-new")).toBeNull();
    expect(read("editor-draft-u9-b9-p2").content).toBe("남의 새 글");
    act(() => hook.result.current.markEdited());
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    expect(read(KEY).content).toBe("고친 글");
  });
});
