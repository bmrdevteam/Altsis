import { CANVAS_IFRAME_SANDBOX } from "components/markdown/canvas/canvasModel";
import { ALT_APP_IFRAME_SANDBOX, bridgeErrorParts, injectAltAppBridge, readAltAppRequest } from "./altAppBridge";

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
    expect(html).toContain('error.code = data.code || "ERROR"');
    expect(html).toContain('error.code = "TIMEOUT"');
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

  test("거절 이유에 앱이 나눌 수 있는 코드를 붙인다", () => {
    expect(bridgeErrorParts({ response: { status: 403, data: { message: "권한이 없습니다.", code: "FORBIDDEN" } } })).toEqual({
      message: "권한이 없습니다.",
      code: "FORBIDDEN",
    });
    expect(bridgeErrorParts({ response: { status: 404, data: { message: "기록 칸을 찾을 수 없습니다." } } }).code).toBe("NOT_FOUND");
    expect(bridgeErrorParts({ code: "VALIDATION", message: "값이 필요합니다." }).code).toBe("VALIDATION");
    expect(bridgeErrorParts({ code: "AI_USAGE_LIMIT_EXCEEDED", message: "한도를 넘었습니다.", status: 403 }).code).toBe("QUOTA");
    expect(bridgeErrorParts({ response: { status: 429, data: { message: "잠시 후" } } }).code).toBe("QUOTA");
    expect(bridgeErrorParts({ code: "TIMEOUT", message: "응답이 없습니다." }).code).toBe("TIMEOUT");
    expect(bridgeErrorParts(new Error("알 수 없음")).code).toBe("ERROR");
  });
});
