import { act, fireEvent, render, screen } from "@testing-library/react";
import { createLiveTurn } from "./liveTurn";
import LiveLine from "./LiveLine";
import LiveText, { revealMs } from "./LiveText";
import LiveTurn from "./LiveTurn";

jest.mock("components/markdown", () => ({ MarkdownViewer: ({ content }: { content: string }) => <div data-testid="markdown">{content}</div> }));

const drawn = () => screen.queryByTestId("markdown")?.textContent ?? null;
/** 그림마다 다음 그림을 예약하므로 잘게 나눠 흘린다. */
const pass = (ms: number) => {
  for (let left = ms; left > 0; left -= 20) act(() => void jest.advanceTimersByTime(Math.min(20, left)));
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("답을 만드는 동안", () => {
  it("쓰기 전에는 생각하는 중 한 줄, 쓰기 시작하면 글이 이어 나온다", () => {
    const turn = createLiveTurn();
    turn.begin();
    const onDraw = jest.fn();
    render(<LiveTurn turn={turn} steps={[]} onDraw={onDraw} />);
    expect(screen.getByRole("button")).toHaveTextContent("생각하는 중…");
    pass(3000);
    expect(screen.getByRole("button")).toHaveTextContent("3초");

    const said = "오늘은 회의가 두 개 있어요. 첫 회의는 아홉 시예요.";
    act(() => turn.append(said));
    expect(screen.queryByRole("button")).toBeNull();
    pass(60);
    const first = drawn()!;
    expect(said.startsWith(first)).toBe(true);
    expect(first.length).toBeLessThan(said.length);
    pass(3000);
    expect(drawn()).toBe(said);
    expect(turn.drawn()).toBe(said.length);
    expect(onDraw).toHaveBeenCalled();
  });

  it("글이 그리는 간격보다 자주 와도 멈추지 않고 그린다", () => {
    const turn = createLiveTurn();
    turn.begin();
    render(<LiveTurn turn={turn} steps={[]} onDraw={jest.fn()} />);
    for (let i = 0; i < 60; i += 1) {
      act(() => turn.append("낱말 "));
      pass(20);
    }
    expect(drawn()!.length).toBeGreaterThan(60);
  });

  it("글이 나온 뒤에 새로 하는 일은 글 아래에 다시 보인다", () => {
    const turn = createLiveTurn();
    turn.begin();
    const { rerender } = render(<LiveTurn turn={turn} steps={["준비 중…"]} onDraw={jest.fn()} />);
    act(() => turn.append("첫 문장이에요. "));
    pass(1000);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<LiveTurn turn={turn} steps={["준비 중…", "답을 찾는 중…"]} onDraw={jest.fn()} />);
    expect(screen.getByRole("button")).toHaveTextContent("답을 찾는 중…");
    expect(drawn()).toBe("첫 문장이에요.");
  });

  it("보낸 글을 거두면 하던 일로 돌아가고, 새 글은 처음부터 쓴다", () => {
    const turn = createLiveTurn();
    turn.begin();
    render(<LiveTurn turn={turn} steps={["기록을 읽는 중…"]} onDraw={jest.fn()} />);
    act(() => turn.append("가정통신문 초안이에요. "));
    pass(1000);
    act(() => turn.append("", true));
    expect(drawn()).toBeNull();
    expect(screen.getByRole("button")).toHaveTextContent("기록을 읽는 중…");
    act(() => turn.append("이번 주 일정이에요. "));
    pass(1000);
    expect(drawn()).toBe("이번 주 일정이에요.");
  });

  it("다른 대화를 보고 돌아오면 보이던 데부터 이어지고, 답이 들어오면 자리를 비운다", () => {
    const turn = createLiveTurn();
    turn.begin();
    const view = render(<LiveTurn turn={turn} steps={[]} onDraw={jest.fn()} />);
    act(() => turn.append("하나 둘 셋 넷"));
    pass(3000);
    view.unmount();
    act(() => turn.append(" 다섯 여섯 일곱 여덟 아홉 열"));
    const { rerender } = render(<LiveTurn turn={turn} steps={[]} onDraw={jest.fn()} />);
    expect(drawn()).toBe("하나 둘 셋 넷");
    expect(turn.take()).toEqual({ text: "하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열", drawn: "하나 둘 셋 넷" });
    rerender(<LiveTurn turn={turn} steps={[]} onDraw={jest.fn()} />);
    expect(drawn()).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("다 온 답 펼치기", () => {
  it("아무리 길어도 1초 안에 다 보이고 한 번 알린다", () => {
    const text = "낱말 ".repeat(1500).trim();
    const onEnd = jest.fn();
    render(<LiveText text={text} onEnd={onEnd} />);
    expect(revealMs(text.length)).toBeLessThan(1000);
    pass(300);
    expect(drawn()!.length).toBeLessThan(text.length);
    pass(700);
    expect(drawn()).toBe(text);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe("지금 하는 일 한 줄", () => {
  it("수만 오르면 줄이 구르지 않고, 일이 바뀌면 구른다", () => {
    const { rerender } = render(<LiveLine steps={["초안 작성 중 (900자 수신)"]} since={0} />);
    const at = () => screen.getByRole("button").innerHTML.match(/data-gone="([^"]*)"/)?.[1];
    rerender(<LiveLine steps={["초안 작성 중 (1240자 수신)"]} since={0} />);
    expect(screen.getByRole("button")).toHaveTextContent("초안 작성 중 (1,240자 수신)");
    expect(at()).toBeUndefined();
    rerender(<LiveLine steps={["초안 작성 중 (1240자 수신)", "표현을 다듬는 중..."]} since={0} />);
    expect(at()).toBe("초안 작성 중");
    fireEvent.click(screen.getByRole("button", { name: "표현을 다듬는 중…" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
