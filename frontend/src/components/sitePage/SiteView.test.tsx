import { fireEvent, render, screen } from "@testing-library/react";
import FileView from "components/drive/file/FileView";
import SourceView from "components/editorModes/SourceView";

// 시험 환경에서 불러오지 못하는 편집기
jest.mock("components/markdown/DocumentView", () => ({ __esModule: true, default: () => null }));

const HTML = "<!DOCTYPE html><html><head></head><body><section><h1>한빛학교</h1></section></body></html>";

/** 시험 환경에는 크기가 없으므로 문서 높이를 정해 준다. */
const load = () => {
  const frame = screen.getByTitle("홈페이지") as HTMLIFrameElement;
  const root = (frame.contentDocument as Document).documentElement;
  root.getBoundingClientRect = () => ({ height: 5000 }) as DOMRect;
  fireEvent.load(frame);
  return { frame, root };
};

beforeAll(() => {
  window.ResizeObserver = window.ResizeObserver ?? (class { observe() {} disconnect() {} unobserve() {} } as never);
});

test("글 안에서는 내용만큼 길어진다", () => {
  render(<SourceView mode="site" content={HTML} />);
  const { frame } = load();
  expect(frame.style.height).toBe("5000px");
});

test("화면 가득 연 파일에서는 칸을 채우고, 문서가 그 안에서 스크롤된다", () => {
  render(<FileView mode="site" content={HTML} />);
  const { frame, root } = load();
  expect(frame.style.height).toBe("");
  expect(root.style.overflow).toBe("");
});
