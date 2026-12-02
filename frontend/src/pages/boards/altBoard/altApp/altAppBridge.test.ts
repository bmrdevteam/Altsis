import { CANVAS_IFRAME_SANDBOX } from "components/markdown/canvas/canvasModel";
import { ALT_APP_IFRAME_SANDBOX, injectAltAppBridge, readAltAppRequest } from "./altAppBridge";

describe("alt app bridge", () => {
  const token = "ab".repeat(16);

  test("토큰과 허용된 메서드만 받는다", () => {
    expect(readAltAppRequest({
      type: "altsis-app-request",
      token,
      requestId: "1",
      method: "data.insert",
      payload: { collection: "messages" },
    }, token)?.method).toBe("data.insert");
    expect(readAltAppRequest({
      type: "altsis-app-request",
      token: "ff".repeat(16),
      requestId: "1",
      method: "data.insert",
    }, token)).toBeNull();
    expect(readAltAppRequest({
      type: "altsis-app-request",
      token,
      requestId: "1",
      method: "data.raw",
    }, token)).toBeNull();
  });

  test("앱 화면에만 SDK를 넣고 부모와 origin을 공유하지 않는다", () => {
    const html = injectAltAppBridge("<html><body><p>앱</p><script>boot()</script></body></html>", token);
    expect(html.indexOf("window.altsis")).toBeGreaterThan(-1);
    expect(html).toContain("context");
    expect(html).toContain("ai.ask");
    expect(readAltAppRequest({
      type: "altsis-app-request",
      token,
      requestId: "2",
      method: "ai.ask",
      payload: { prompt: "요약해 줘" },
    }, token)?.method).toBe("ai.ask");
    expect(html.indexOf("window.altsis")).toBeLessThan(html.indexOf("<p>앱</p>"));
    expect(html).toContain(token);
    expect(html).toContain("응답이 없습니다");
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("connect-src 'none'");
    expect(html).not.toContain("/altsis-libs/chart.min.js");
    const withChart = injectAltAppBridge(
      '<html data-libs="chart"><body><p>앱</p></body></html>',
      token,
      { origin: "http://localhost:3030" }
    );
    expect(withChart).toContain("http://localhost:3030/altsis-libs/chart.min.js");
    expect(withChart).toContain("script-src 'unsafe-inline' http://localhost:3030");
    expect(withChart).not.toContain("cdn");
    expect(CANVAS_IFRAME_SANDBOX).not.toContain("allow-same-origin");
    expect(CANVAS_IFRAME_SANDBOX).toContain("allow-scripts");
    expect(ALT_APP_IFRAME_SANDBOX).not.toContain("allow-same-origin");
    expect(ALT_APP_IFRAME_SANDBOX).toContain("allow-scripts");
    expect(ALT_APP_IFRAME_SANDBOX).toContain("allow-forms");
  });
});
