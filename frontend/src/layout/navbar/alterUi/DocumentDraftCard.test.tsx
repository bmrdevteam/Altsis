import { render, screen } from "@testing-library/react";
import DocumentDraftCard from "./DocumentDraftCard";

// 마크다운 묶음은 코드 편집기(ESM)까지 불러와 jest가 읽지 못한다. 다른 Alter 카드 시험과 같이 보기만 바꾼다.
jest.mock("components/markdown", () => ({
  MarkdownViewer: ({ content }: { content: string }) => <div data-testid="markdown">{content}</div>,
  MarkdownWysiwygView: ({ content }: { content: string }) => <div data-testid="markdown">{content}</div>,
  MarkdownEditor: () => null,
  useEditorDraft: () => ({}),
}));

const GAME =
  "<!doctype html><html><body><h1>스네이크 게임</h1><button>새 게임</button><script>start()</script></body></html>";

beforeEach(() => {
  window.localStorage.clear();
});

describe("문서 초안 카드가 종류를 고른다(2026-12-18 스네이크 게임이 일반 문서 카드로 글자만 보임)", () => {
  it("웹 문서 초안은 웹 문서 카드로, 누르기 전에는 실행하지 않는다", () => {
    const { container } = render(
      <DocumentDraftCard
        draft={{ kind: "document", title: "스네이크 게임", content: GAME, docType: "web", writeMode: "create" }}
        applied={false}
        canApply
        onApply={() => undefined}
      />
    );
    expect(screen.getByRole("button", { name: "실행" })).toBeTruthy();
    // 실행 창(제목이 「… 실행 화면」)은 누르기 전에는 없다. 미리보기를 뜨는 창은 따로 있다(WebDocPreview).
    expect(container.querySelector('iframe[title$="실행 화면"]')).toBeNull();
    expect(screen.queryByText(/일반 문서/)).toBeNull();
    expect(screen.queryByRole("button", { name: /문서에 넣기/ })).toBeNull();
  });

  it("일반 '문서'로 남은 예전 HTML 페이지 초안도 웹 문서 카드로 보인다", () => {
    render(
      <DocumentDraftCard
        draft={{ kind: "document", title: "스네이크 게임", content: GAME, docType: "general" }}
        applied={false}
        canApply={false}
        onApply={() => undefined}
      />
    );
    expect(screen.getByRole("button", { name: "실행" })).toBeTruthy();
  });

  it("글자 수는 보이는 글만 센다(표 줄과 마크다운 기호, 줄바꿈 제외)", () => {
    render(
      <DocumentDraftCard
        draft={{ kind: "document", title: "주간 안내", content: "## 이번 주\n\n| 요일 | 일정 |\n| --- | --- |\n| 월 |  |", docType: "general" }}
        applied={false}
        canApply={false}
        onApply={() => undefined}
      />
    );
    expect(screen.getByText(/· 9자|^9자/)).toBeTruthy();
  });

  it("글 문서는 그대로 문서 카드", () => {
    render(
      <DocumentDraftCard
        draft={{ kind: "document", title: "공개수업 안내", content: "학부모님께 안내합니다.", docType: "general" }}
        applied={false}
        canApply={false}
        onApply={() => undefined}
      />
    );
    expect(screen.queryByRole("button", { name: "실행" })).toBeNull();
    expect(screen.getAllByText(/일반 문서/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("학부모님께 안내합니다.").length).toBeGreaterThan(0);
  });
});
