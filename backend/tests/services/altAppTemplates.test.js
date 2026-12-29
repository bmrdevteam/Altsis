import { APP_TEMPLATES, getAppTemplate } from "../../src/services/altAppTemplates.js";
import { validateHtml } from "../../src/services/altAppPackage.js";

describe("alt app templates", () => {
  test("신청·예약·채팅 예제는 바로 실행할 수 있는 HTML이다", () => {
    expect(Object.keys(APP_TEMPLATES)).toEqual(["request", "booking", "chat"]);
    for (const template of Object.values(APP_TEMPLATES)) {
      expect(() => validateHtml(template.html)).not.toThrow();
      expect(template.html.indexOf("function boot")).toBeLessThan(template.html.indexOf("boot(async"));
      const body = template.html.slice(template.html.indexOf("boot(async"));
      const selectAt = body.indexOf(".select(");
      const bindAt = body.search(/\.onsubmit\s*=|bindSeats\(\);/);
      expect(bindAt).toBeGreaterThan(-1);
      expect(bindAt).toBeLessThan(selectAt);
      expect(template.collections.length).toBeGreaterThan(0);
      expect(["submission", "shared", "dashboard"]).toContain(template.policyTemplate);
    }
    expect(getAppTemplate("missing")).toBeNull();
  });
});
