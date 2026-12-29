import { act, renderHook } from "@testing-library/react";
import type { TAlterPageContext } from "./alterContext";
import usePageContexts from "./openSource";

const page = (over: Partial<TAlterPageContext> = {}): TAlterPageContext => ({ pageType: "form-response", label: "보드 · 보고서", suggestedSkills: ["form-response-draft", "chat"], ...over });
const deck = (label = "발표 칸") => ({ label, skill: "deck-draft" as const, page: { applyDeckDraft: jest.fn(), getDeckView: () => null } });

const setup = () => renderHook(() => usePageContexts()).result;

test("화면이 내려가면 앞 화면의 문맥으로 돌아간다", () => {
  const now = setup();
  let leave = () => {};
  act(() => void now.current.registerPageContext(page({ pageType: "board" })));
  act(() => void (leave = now.current.registerPageContext(page())));
  expect(now.current.pageContext?.pageType).toBe("form-response");
  act(() => leave());
  expect(now.current.pageContext?.pageType).toBe("board");
});

test("칸을 열면 화면은 그대로 두고 초안을 넣는 길과 스킬만 더한다", () => {
  const now = setup();
  const source = deck();
  act(() => void now.current.registerPageContext(page()));
  act(() => void now.current.registerOpenSource(source));
  expect(now.current.pageContext).toMatchObject({ pageType: "form-response", label: "보드 · 보고서", openSource: { label: "발표 칸", focused: false } });
  expect(now.current.pageContext?.applyDeckDraft).toBe(source.page.applyDeckDraft);
  expect(now.current.pageContext?.suggestedSkills).toEqual(["form-response-draft", "deck-draft", "chat"]);
});

test("칸이 여럿이면 마지막으로 쓴 칸에 넣고, 쓰는 동안은 그 스킬이 맨 앞이다", () => {
  const now = setup();
  const [first, second] = [deck("첫째"), deck("둘째")];
  act(() => void now.current.registerPageContext(page()));
  let handle = { focus: (_on: boolean) => {}, leave: () => {} };
  act(() => {
    now.current.registerOpenSource(first);
    handle = now.current.registerOpenSource(second);
  });
  expect(now.current.pageContext?.openSource?.label).toBe("첫째");
  act(() => handle.focus(true));
  expect(now.current.pageContext?.suggestedSkills[0]).toBe("deck-draft");
  act(() => handle.focus(false));
  expect(now.current.pageContext?.openSource).toEqual({ label: "둘째", skill: "deck-draft", focused: false });
  expect(now.current.pageContext?.applyDeckDraft).toBe(second.page.applyDeckDraft);
  act(() => handle.leave());
  expect(now.current.pageContext?.openSource?.label).toBe("첫째");
});

test("화면을 알리지 않은 곳에서는 칸도 알리지 않는다", () => {
  const now = setup();
  act(() => void now.current.registerOpenSource(deck()));
  expect(now.current.pageContext).toBeNull();
});
