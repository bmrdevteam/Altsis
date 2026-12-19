import { act, render } from "@testing-library/react";
import WebDocPreview from "./WebDocPreview";
import { webDocFromFence, webDocId } from "./webDoc";
import { PREVIEW_TIMEOUT_MS, WEB_DOC_PREVIEW_MESSAGE, readPreview, resetPreviewTurnsForTest, savePreview } from "./webDocPreview";

const doc = webDocFromFence("html", "<!doctype html><html><head><title>성경 읽기</title></head><body><script>1</script></body></html>")!;

const runner = (container: HTMLElement) => container.querySelector<HTMLIFrameElement>('iframe[sandbox="allow-scripts"]');

beforeEach(() => {
  jest.useFakeTimers();
  window.localStorage.clear();
  resetPreviewTurnsForTest();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("웹 문서 미리보기(시안 H1·H2)", () => {
  it("뜬 모습이 없으면 실행 창과 같은 막힌 창에서 한 번 돌려 뜬다", () => {
    const { container } = render(<WebDocPreview doc={doc} variant="card" />);
    const frame = runner(container);
    expect(frame).not.toBeNull();
    expect(frame?.getAttribute("srcdoc")).toContain("connect-src 'none'");
    expect(frame?.getAttribute("allow")).toContain("camera 'none'");
  });

  it("뜬 모습을 받으면 저장하고, 권한 없는 창에 그림처럼 보인다", () => {
    const { container } = render(<WebDocPreview doc={doc} variant="card" />);
    const frame = runner(container)!;
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: WEB_DOC_PREVIEW_MESSAGE, html: "<p>오늘의 말씀</p>" }, source: frame.contentWindow }));
    });
    expect(runner(container)).toBeNull();
    const shown = container.querySelector('iframe[sandbox=""]');
    expect(shown?.getAttribute("srcdoc")).toContain("오늘의 말씀");
    expect(readPreview(webDocId(doc))).toBe("<p>오늘의 말씀</p>");
  });

  it("다른 창에서 온 메시지는 받지 않는다", () => {
    const { container } = render(<WebDocPreview doc={doc} variant="card" />);
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: WEB_DOC_PREVIEW_MESSAGE, html: "<p>가짜</p>" }, source: window }));
    });
    expect(runner(container)).not.toBeNull();
    expect(readPreview(webDocId(doc))).toBeNull();
  });

  it("정해진 시간 안에 모습이 오지 않으면 미리보기 없이 둔다", () => {
    const { container } = render(<WebDocPreview doc={doc} variant="thumb" />);
    act(() => {
      jest.advanceTimersByTime(PREVIEW_TIMEOUT_MS + 10);
    });
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("저장해 둔 모습이 있으면 다시 돌리지 않는다", () => {
    savePreview(webDocId(doc), "<p>저장한 모습</p>");
    const { container } = render(<WebDocPreview doc={doc} variant="card" />);
    expect(runner(container)).toBeNull();
    expect(container.querySelector('iframe[sandbox=""]')?.getAttribute("srcdoc")).toContain("저장한 모습");
  });
});
