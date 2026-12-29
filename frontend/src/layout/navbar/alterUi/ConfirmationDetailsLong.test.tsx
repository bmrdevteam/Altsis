import { render, screen } from "@testing-library/react";
import { longCardText } from "./longCardText";
import ConfirmationDetails from "./ConfirmationDetails";

jest.mock("components/markdown", () => ({ MarkdownViewer: ({ content }: { content: string }) => <div data-testid="markdown">{content}</div> }));

test("본문은 줄이지 않고 마크다운으로, 짧은 값은 글로 보인다", () => {
  render(<ConfirmationDetails details={[{ fields: [{ label: "제목", value: "복사용지 구입" }, { label: "본문", value: "1. 관련\n2. 구입  끝.", long: true }] }]} />);
  expect(screen.getAllByTestId("markdown")).toHaveLength(1);
  expect(screen.getByTestId("markdown").textContent).toBe("1. 관련  \n2. 구입  끝.");
  expect(screen.getByText("복사용지 구입")).toBeTruthy();
});

test("줄바꿈은 그대로, 표 앞뒤는 빈 줄", () => {
  expect(longCardText("가. 일시\n나. 장소\n| 품명 | 금액 |\n|---|---|\n| 용지 | 1 |\n끝.")).toBe("가. 일시  \n나. 장소\n\n| 품명 | 금액 |\n|---|---|\n| 용지 | 1 |\n\n끝.");
});
