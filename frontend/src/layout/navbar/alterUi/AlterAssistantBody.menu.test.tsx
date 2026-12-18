import { act, fireEvent, render, screen } from "@testing-library/react";
import { AlterAssistantBody } from "./AlterAssistantBody";
import { MENU_SETTLE_MS } from "./AnswerMenu";
import { resetAnswerHintForTest } from "./answerHint";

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

beforeEach(() => {
  jest.useFakeTimers();
  window.localStorage.clear();
  resetAnswerHintForTest();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("Alter 답 메뉴", () => {
  it("짧은 답은 아래에 단추 줄이 없고, '…'로 복사·텍스트 선택을 연다", () => {
    render(<AlterAssistantBody content="네, 내일 3교시예요." actions />);
    expect(screen.queryByRole("button", { name: /^복사$/ })).toBeNull();
    openMenu();
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "복사" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "텍스트 선택" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /엑셀/ })).toBeNull();
  });

  it("표 답의 메뉴에는 엑셀·Word·PDF 받기가 있다", () => {
    render(<AlterAssistantBody content={`점수예요.\n\n${TABLE}`} actions />);
    openMenu();
    expect(screen.getByRole("menuitem", { name: "엑셀로 받기" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Word로 받기" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "PDF로 저장" })).toBeTruthy();
  });

  it("Esc로 메뉴를 닫는다", () => {
    render(<AlterAssistantBody content="네." actions />);
    openMenu();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("긴 문서는 결과 카드로 접고, 누르면 전체 보기가 열린다", () => {
    const long = `## 학기 평가 안내\n\n${"평가 기준을 설명합니다. ".repeat(60)}\n\n${TABLE}`;
    render(<AlterAssistantBody content={long} actions />);
    expect(screen.queryByTestId("markdown")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /학기 평가 안내/ }));
    const dialog = screen.getByRole("dialog", { name: "학기 평가 안내" });
    expect(dialog).toHaveTextContent("평가 기준을 설명합니다.");
    expect(screen.getByRole("button", { name: /엑셀/ })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("첫 사용 안내는 한 답에만 보이고, 알겠어요를 누르면 다시 보이지 않는다", () => {
    const { unmount } = render(
      <>
        <AlterAssistantBody content="첫 답" actions />
        <AlterAssistantBody content="둘째 답" actions />
      </>
    );
    const ok = screen.getAllByRole("button", { name: "알겠어요" });
    expect(ok).toHaveLength(1);
    fireEvent.click(ok[0]);
    expect(screen.queryByRole("button", { name: "알겠어요" })).toBeNull();
    unmount();
    render(<AlterAssistantBody content="셋째 답" actions />);
    expect(screen.queryByRole("button", { name: "알겠어요" })).toBeNull();
  });

  it("actions가 없으면 예전처럼 본문만 그린다", () => {
    render(<AlterAssistantBody content="생각 중인 답" />);
    expect(screen.getByTestId("markdown")).toHaveTextContent("생각 중인 답");
    expect(screen.queryByRole("button", { name: /답 메뉴/ })).toBeNull();
  });
});
