import { render, screen } from "@testing-library/react";
import { AlterAssistantBody } from "./AlterAssistantBody";

jest.mock("components/markdown", () => ({
  MarkdownViewer: ({ content }: { content: string }) => <div data-testid="markdown">{content}</div>,
  MarkdownWysiwygView: ({ content }: { content: string }) => <div data-testid="markdown">{content}</div>,
  MarkdownEditor: () => null,
  useEditorDraft: () => ({}),
}));

const PAGE = "<!doctype html><html><head><title>테트리스</title></head><body><script>let s = 0;</script></body></html>";

beforeEach(() => window.localStorage.clear());

describe("Alter 답 속 웹 문서", () => {
  it("다 쓴 답의 html 페이지는 글과 떼어 카드로 보이고, 저절로 실행하지 않는다", () => {
    const { container } = render(
      <AlterAssistantBody content={`테트리스를 만들었어요.\n\n\`\`\`html\n${PAGE}\n\`\`\`\n\n방향키로 움직여요.`} actions />
    );
    const texts = screen.getAllByTestId("markdown").map((el) => el.textContent);
    expect(texts).toEqual(["테트리스를 만들었어요.", "방향키로 움직여요."]);
    expect(screen.getByRole("button", { name: "실행" })).toBeTruthy();
    // 실행 창(제목이 「… 실행 화면」)은 누르기 전에는 없다. 미리보기를 뜨는 창은 따로 있다(WebDocPreview).
    expect(container.querySelector('iframe[title$="실행 화면"]')).toBeNull();
  });

  it("쓰는 중인 답(메뉴 없음)도 html-app을 저절로 실행하지 않는다", () => {
    const { container } = render(<AlterAssistantBody content={"만드는 중\n\n```html-app\n<script>go()</script>"} />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.queryByRole("button", { name: "실행" })).toBeNull();
  });
});
