import { render, screen } from "@testing-library/react";
import DocumentView from "./DocumentView";

let mockAuth: any = null;
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("./MarkdownViewer", () => ({
  __esModule: true,
  default: ({ content, allowHtmlApp }: any) => (
    <div data-testid="legacy" data-html-app={String(!!allowHtmlApp)}>{content}</div>
  ),
}));
jest.mock("./MarkdownWysiwygView", () => ({
  __esModule: true,
  default: ({ content }: any) => <div data-testid="unified">{content}</div>,
}));

const withFlag = (legacyDocumentViewer?: boolean) => ({
  currentSchool: { academyFeatures: { legacyDocumentViewer } },
});

describe("DocumentView 보기 스위치", () => {
  test("기본은 편집기와 같은 보기", () => {
    mockAuth = withFlag(undefined);
    render(<DocumentView content="본문" />);
    expect(screen.getByTestId("unified")).toHaveTextContent("본문");
  });

  test("소유자가 예전 보기를 켜면 예전 보기로, 캔버스 실행은 그대로", () => {
    mockAuth = withFlag(true);
    render(<DocumentView content="본문" />);
    expect(screen.getByTestId("legacy")).toHaveAttribute("data-html-app", "true");
  });

  test("로그인 정보가 없는 화면에서도 깨지지 않는다", () => {
    mockAuth = null;
    render(<DocumentView content="본문" />);
    expect(screen.getByTestId("unified")).toBeInTheDocument();
  });
});
