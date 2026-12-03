import fs from "fs";
import path from "path";
import { CANNED_APPS } from "../../src/services/altAppCanned.js";
import { checkPostedHtml } from "../../src/services/altAppCheck.js";

const backendRoot = path.resolve(__dirname, "../..");

describe("POST /api/alt-apps/check", () => {
  test("로그인 뒤에 등록되고 화면 주소보다 앞에 있다", () => {
    const routes = fs.readFileSync(path.join(backendRoot, "src/routes/altApps.js"), "utf8");
    const controller = fs.readFileSync(path.join(backendRoot, "src/controllers/altApps.js"), "utf8");
    const checkAt = routes.indexOf('router.post("/check", isLoggedIn, altApps.checkHtml)');
    const formAt = routes.indexOf('router.get("/:formId"');
    expect(checkAt).toBeGreaterThan(-1);
    expect(formAt).toBeGreaterThan(checkAt);
    expect(controller).toContain("export const checkHtml");
    expect(controller).toContain("checkPostedHtml(html, collections)");
    expect(controller).toContain("res.status(200).send");
  });

  test("HTML과 기록 칸을 검사하고 본문이나 비밀 값은 돌려주지 않는다", () => {
    const secret = "sk-abcdefghijklmnopqrstuvwxyz";
    const blocked = checkPostedHtml(
      `<script src="evil.js"></script><script>var api_key = "${secret}";</script>`,
      []
    );
    expect(blocked.errors.map((item) => item.rule)).toEqual(expect.arrayContaining([
      "html-incomplete",
      "ext-resource",
      "secret-literal",
    ]));
    expect(blocked.errors.every((item) => item.fix)).toBe(true);
    expect(blocked.html).toBeUndefined();
    expect(JSON.stringify(blocked)).not.toContain(secret);

    const warned = checkPostedHtml(
      "<!DOCTYPE html><html><body><script>location.href = '#next'; altsis.from('entries').insert({ title: 'a', memo: '숨은' });</script></body></html>",
      [{ name: "entries", fields: [{ key: "title", type: "string" }] }]
    );
    expect(warned.errors).toEqual([]);
    expect(warned.warnings.map((item) => item.rule)).toEqual(expect.arrayContaining([
      "nav-escape",
      "field-undeclared",
    ]));
    expect(warned.warnings.some((item) => item.message.includes("memo"))).toBe(true);

    const reading = checkPostedHtml(CANNED_APPS.reading.html, CANNED_APPS.reading.dataNeeds);
    expect(reading.errors).toEqual([]);
    expect(reading.rulesVersion).toBeTruthy();
  });
});
