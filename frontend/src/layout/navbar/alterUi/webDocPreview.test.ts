import {
  PREVIEW_KEEP,
  PREVIEW_MAX_CHARS,
  WEB_DOC_PREVIEW_MESSAGE,
  previewFromMessage,
  previewSrcDoc,
  readPreview,
  resetPreviewTurnsForTest,
  savePreview,
  takePreviewTurn,
  withPreviewCapture,
} from "./webDocPreview";

beforeEach(() => {
  window.localStorage.clear();
  resetPreviewTurnsForTest();
});

describe("웹 문서 미리보기 뜨기(시안 H)", () => {
  it("뜨는 문서는 막는 규칙(CSP)이 맨 앞이고, 모습을 뜨는 스크립트가 그 뒤에 붙는다", () => {
    const html = withPreviewCapture("<!doctype html><html><body><canvas></canvas></body></html>");
    expect(html.indexOf("Content-Security-Policy")).toBeLessThan(html.indexOf(WEB_DOC_PREVIEW_MESSAGE));
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("toDataURL");
  });

  it("보일 때 문서에도 막는 규칙을 다시 단다", () => {
    expect(previewSrcDoc("<html><body>앱</body></html>")).toContain("connect-src 'none'");
  });

  it("미리보기 메시지만 받고, 너무 큰 모습은 실패로 본다", () => {
    expect(previewFromMessage({ type: "other", html: "<p>" })).toBeUndefined();
    expect(previewFromMessage("text")).toBeUndefined();
    expect(previewFromMessage({ type: WEB_DOC_PREVIEW_MESSAGE, html: "<p>앱</p>" })).toBe("<p>앱</p>");
    expect(previewFromMessage({ type: WEB_DOC_PREVIEW_MESSAGE, html: 3 })).toBe("");
    expect(previewFromMessage({ type: WEB_DOC_PREVIEW_MESSAGE, html: "x".repeat(PREVIEW_MAX_CHARS + 1) })).toBe("");
  });

  it("뜬 모습은 가장 최근 것만 정해진 수만큼 남긴다", () => {
    for (let i = 0; i <= PREVIEW_KEEP; i += 1) savePreview(`doc${i}`, `<p>${i}</p>`);
    expect(readPreview("doc0")).toBeNull();
    expect(readPreview(`doc${PREVIEW_KEEP}`)).toBe(`<p>${PREVIEW_KEEP}</p>`);
  });

  it("한 번에 한 카드만 뜨고, 앞 카드가 끝나면 다음 차례가 온다", () => {
    const order: string[] = [];
    let finishFirst = () => {};
    takePreviewTurn((done) => {
      order.push("first");
      finishFirst = done;
    });
    const cancel = takePreviewTurn(() => order.push("gone"));
    takePreviewTurn(() => order.push("second"));
    cancel();
    expect(order).toEqual(["first"]);
    finishFirst();
    finishFirst();
    expect(order).toEqual(["first", "second"]);
  });
});
