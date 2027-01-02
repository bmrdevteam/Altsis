import { act, fireEvent, render, screen } from "@testing-library/react";
import AnswerMessage from "./AnswerMessage";
import { MENU_SETTLE_MS } from "./AnswerMenu";
import { LONG_PRESS_MS } from "./MessageActions";
import OwnMessage from "./OwnMessage";

jest.mock("components/markdown", () => ({
  MarkdownViewer: ({ content }: { content: string }) => <div data-testid="markdown">{content}</div>,
  MarkdownWysiwygView: ({ content }: { content: string }) => <div data-testid="markdown">{content}</div>,
  MarkdownEditor: () => null,
  useEditorDraft: () => ({}),
}));

const TABLE = "| 이름 | 점수 |\n|---|---:|\n| 김하늘 | 85 |";

/** '…' 단추로 메뉴를 열고, 손을 뗀 클릭으로 보지 않도록 잠깐 기다린다. */
const openMenu = () => {
  fireEvent.click(screen.getByRole("button", { name: /답 메뉴/ }));
  act(() => {
    jest.advanceTimersByTime(MENU_SETTLE_MS + 10);
  });
};

/** jsdom에는 PointerEvent가 없어 손가락 누름을 만들어 보낸다. */
const touch = (type: string, clientX: number, clientY: number) => Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY }), { pointerType: "touch" });

beforeEach(() => {
  jest.useFakeTimers();
  window.localStorage.clear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("Alter 답의 기능 단추", () => {
  it("막대에는 복사와 ⋯, 메뉴에는 텍스트 선택까지", () => {
    render(<AnswerMessage content="네, 내일 3교시예요." />);
    const bar = screen.getByRole("toolbar", { name: "답 단추" });
    expect(Array.from(bar.querySelectorAll("button")).map((b) => b.getAttribute("aria-label"))).toEqual(["복사", "답 메뉴: 복사·받기"]);
    openMenu();
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "복사" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "텍스트 선택" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /엑셀/ })).toBeNull();
  });

  it("시각 옆에 이 답에 쓴 Alt를 적고, 모르면 시각만 적는다", () => {
    const { rerender } = render(<AnswerMessage content="네." time="오후 06:28" altTokens={24000} />);
    expect(screen.getByText("오후 06:28 · 2.4 Alt")).toBeTruthy();
    rerender(<AnswerMessage content="네." time="오후 06:28" altTokens={0} />);
    expect(screen.getByText("오후 06:28 · 0 Alt")).toBeTruthy();
    rerender(<AnswerMessage content="네." time="오후 06:28" />);
    expect(screen.getByText("오후 06:28")).toBeTruthy();
  });

  it("표 답의 메뉴에는 엑셀·Word·PDF 받기가 있다", () => {
    render(<AnswerMessage content={`점수예요.\n\n${TABLE}`} />);
    openMenu();
    expect(screen.getByRole("menuitem", { name: "엑셀로 받기" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Word로 받기" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "PDF로 저장" })).toBeTruthy();
  });

  it("Esc로 메뉴를 닫는다", () => {
    render(<AnswerMessage content="네." />);
    openMenu();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("긴 문서는 결과 카드로 접고, 누르면 전체 보기가 열린다", () => {
    const long = `## 학기 평가 안내\n\n${"평가 기준을 설명합니다. ".repeat(60)}\n\n${TABLE}`;
    render(<AnswerMessage content={long} />);
    expect(screen.queryByTestId("markdown")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "학기 평가 안내 열기" }));
    const dialog = screen.getByRole("dialog", { name: "학기 평가 안내" });
    expect(dialog).toHaveTextContent("평가 기준을 설명합니다.");
    expect(screen.getByRole("button", { name: /엑셀/ })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("복사하면 단추가 체크로 바뀌고 「복사했어요」로 읽힌다", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AnswerMessage content="내일 3교시" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "복사" }));
    });
    expect(writeText).toHaveBeenCalledWith("내일 3교시");
    expect(screen.getByRole("button", { name: "복사했어요" })).toBeTruthy();
  });

  it("「다시」는 다시 물을 수 있는 답에만 있다", () => {
    const onAgain = jest.fn();
    const { rerender } = render(<AnswerMessage content="네." />);
    expect(screen.queryByRole("button", { name: "다시" })).toBeNull();
    rerender(<AnswerMessage content="네." onAgain={onAgain} />);
    fireEvent.click(screen.getByRole("button", { name: "다시" }));
    expect(onAgain).toHaveBeenCalledTimes(1);
  });

  it("휴대폰: 길게 누르면 시트가 열리고, 움직이면(스크롤) 열리지 않는다", () => {
    render(<AnswerMessage content="네, 내일 3교시예요." />);
    const text = screen.getByTestId("markdown");
    const down = () => fireEvent(text, touch("pointerdown", 10, 10));
    down();
    fireEvent(text, touch("pointermove", 10, 60));
    act(() => {
      jest.advanceTimersByTime(LONG_PRESS_MS + 10);
    });
    expect(screen.queryByRole("menu")).toBeNull();
    down();
    act(() => {
      jest.advanceTimersByTime(LONG_PRESS_MS + 10);
    });
    expect(screen.getByRole("menu").className).toContain("menuSheet");
  });

  it("막대 안에서는 화살표로 움직이고, Tab으로는 하나만 지난다", () => {
    render(<AnswerMessage content="네." onAgain={jest.fn()} />);
    const buttons = Array.from(screen.getByRole("toolbar").querySelectorAll("button"));
    expect(buttons.map((b) => b.tabIndex)).toEqual([0, -1, -1]);
    buttons[0].focus();
    fireEvent.keyDown(buttons[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[1]);
  });
});

describe("내 말의 기능 단추", () => {
  it("복사와 고치기가 있고, 고치기는 그 말을 돌려준다", () => {
    const onEdit = jest.fn();
    render(<OwnMessage text="명단 보여 줘" onEdit={onEdit} />);
    expect(screen.getByRole("button", { name: "복사" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "고치기" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("파일만 보낸 말에는 단추가 없다", () => {
    render(<OwnMessage text="" files={<span>계획서.pdf</span>} onEdit={jest.fn()} />);
    expect(screen.queryByRole("toolbar")).toBeNull();
  });
});
