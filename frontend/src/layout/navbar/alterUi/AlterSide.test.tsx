import { render, screen } from "@testing-library/react";
import AlterSide, { resultsOf } from "./AlterSide";
import type { ChatMessage } from "./chatMessage";
import { runWord } from "./confirmLabels";
import { setupGoName } from "./setupCard";

const site = { kind: "site", title: "학교 소개", look: "", ops: [] };
const messages = [
  { id: "u1", role: "user", content: "소개를 보강해 줘" },
  {
    id: "a1",
    role: "assistant",
    content: "했어요.",
    skill: "site-draft",
    draft: site,
    thinking: ["홈페이지를 읽는 중", "구역을 쓰는 중"],
    links: [
      { kind: "web", title: "한빛학교", path: "https://example.com/a" },
      { kind: "guide", title: "안내", path: "/guide" },
    ],
  },
  { id: "a2", role: "assistant", content: "다시 했어요.", skill: "site-draft", draft: site },
] as unknown as ChatMessage[];

const wide = (matches: boolean) => {
  window.matchMedia = jest.fn().mockReturnValue({ matches, addEventListener: jest.fn(), removeEventListener: jest.fn() });
};
const original = window.matchMedia;
afterEach(() => {
  window.matchMedia = original;
});

describe("전체 화면의 옆 칸", () => {
  it("같은 이름의 결과는 한 번만 센다", () => {
    expect(resultsOf(messages).map((one) => one.name)).toEqual(["학교 소개"]);
  });

  it("넓은 창에서만 한 일·결과·참고한 자료를 보인다", () => {
    wide(false);
    const { container, unmount } = render(<AlterSide messages={messages.slice(0, 2)} live={[]} busy={false} hostRef={jest.fn()} />);
    expect(container.innerHTML).toBe("");
    unmount();
    wide(true);
    render(<AlterSide messages={messages.slice(0, 2)} live={[]} busy={false} hostRef={jest.fn()} />);
    expect(screen.getAllByRole("heading").map((one) => one.textContent)).toEqual(["진행 상황", "결과", "참고한 자료"]);
    expect(screen.getAllByRole("link").map((one) => one.textContent)).toEqual(["한빛학교"]);
  });

  it("보일 것이 없으면 자리를 차지하지 않고, 내용이 열리면 목록 대신 내용만 보인다", () => {
    wide(true);
    const { container, rerender } = render(<AlterSide messages={[]} live={[]} busy={false} hostRef={jest.fn()} />);
    expect(container.querySelector("aside")).toHaveAttribute("hidden");
    rerender(<AlterSide messages={messages} live={[]} busy hostRef={jest.fn()} />);
    expect(screen.queryByRole("heading")).toBeNull();
  });
});

describe("단추의 짧은 이름", () => {
  it("확인 카드는 도구가 하는 일, 모르는 도구는 「진행」", () => {
    expect(runWord({ skillId: "create_calendar_event" })).toBe("추가");
    expect(runWord({ skillId: "delete_calendar_event" })).toBe("삭제");
    expect(runWord({ skillId: "unknown_tool" })).toBe("진행");
  });

  it("설정 카드는 스킬이 하는 일", () => {
    expect([setupGoName("evaluation"), setupGoName("search"), setupGoName("document-review"), setupGoName("assessment-grade"), setupGoName("deck")]).toEqual(["쓰기", "찾기", "점검", "채점", "만들기"]);
  });
});
