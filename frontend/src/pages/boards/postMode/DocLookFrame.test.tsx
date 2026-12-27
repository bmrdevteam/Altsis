import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "i18n";
import LookButton from "components/samples/LookButton";
import DocLookFrame, { useDocLook } from "./DocLookFrame";

jest.mock("components/markdown/MarkdownWysiwygView", () => ({ __esModule: true, default: () => null }));

const TITLED = '### <span style="color: #1a1a1a; font-size: 19px; font-family: \'Noto Serif KR\', serif">**일정**</span>\n\n<p style="text-align: center"><span style="color: #5c5c5c; font-size: 12px">자르는 선</span></p>';
const STYLED = `${TITLED}\n\n<table><tbody><tr><td style="background-color: #f4f4f4">가</td></tr></tbody></table>`;

const Screen = ({ start }: { start: string }) => {
  const [content, setContent] = useState(start);
  const look = useDocLook(content);
  return (
    <>
      <LookButton worn={look.worn} open={look.open} onClick={look.toggle} />
      <DocLookFrame look={look} content={content} onChange={setContent}>
        <pre data-testid="text">{content}</pre>
      </DocLookFrame>
    </>
  );
};

test("스타일 없이 쓴 문서에는 단추가 없다", () => {
  render(<Screen start="# 제목" />);
  expect(screen.queryByRole("button")).toBeNull();
});

test("판을 열어 고르면 글은 그대로이고 스타일과 단추 이름이 바뀐다", async () => {
  render(<Screen start={STYLED} />);
  fireEvent.click(screen.getByRole("button", { name: "지금 스타일: 먹" }));
  fireEvent.click(await screen.findByRole("button", { name: "청람" }));
  const text = screen.getByTestId("text").textContent;
  expect(text).toContain("**일정**");
  expect(text).toContain("#14305c");
  expect(text).not.toContain("#1a1a1a");
});
