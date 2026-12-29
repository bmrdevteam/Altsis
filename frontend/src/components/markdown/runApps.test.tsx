/** 앱을 실행하지 않는 보기: HTML 앱 블록이 프레임이 아니라 코드로 보인다(다른 학원이 만든 템플릿의 미리 보기). */
import { render, waitFor } from "@testing-library/react";
import MarkdownWysiwygView from "./MarkdownWysiwygView";

jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

const APP = "```html-app\n<h1>안녕</h1><script>document.title = 'x'</script>\n```";

test("runApps가 거짓이면 프레임 없이 코드만 보인다", async () => {
  const { container } = render(<MarkdownWysiwygView content={APP} runApps={false} />);
  await waitFor(() => expect(container.querySelector("pre code")).toHaveTextContent("안녕"));
  expect(container.querySelector("iframe")).toBeNull();
});

test("기본은 앱을 실행한다", async () => {
  const { container } = render(<MarkdownWysiwygView content={APP} />);
  await waitFor(() => expect(container.querySelector('[data-embed-stop], iframe')).not.toBeNull());
  expect(container.querySelector("pre code")).toBeNull();
});
