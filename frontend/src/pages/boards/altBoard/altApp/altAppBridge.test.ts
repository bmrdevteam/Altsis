import i18n from "i18n";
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
    expect(html.indexOf("window.altsis")).toBeLessThan(html.indexOf("<p>앱</p>"));
    expect(html).toContain(token);
    expect(html).toContain("응답이 없습니다");
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("connect-src 'none'");
    expect(CANVAS_IFRAME_SANDBOX).not.toContain("allow-same-origin");
    expect(CANVAS_IFRAME_SANDBOX).toContain("allow-scripts");
    expect(ALT_APP_IFRAME_SANDBOX).not.toContain("allow-same-origin");
    expect(ALT_APP_IFRAME_SANDBOX).toContain("allow-scripts");
    expect(ALT_APP_IFRAME_SANDBOX).toContain("allow-forms");
  });

  test("영어 화면에서는 앱이 받는 실패 글도 영어다", async () => {
    await i18n.changeLanguage("en");
    const html = injectAltAppBridge("<html><body></body></html>", token);
    await i18n.changeLanguage("ko");
    expect(html).toContain('new Error("No response. Please try again.")');
    expect(html).not.toMatch(/[가-힣]/);
  });
});
