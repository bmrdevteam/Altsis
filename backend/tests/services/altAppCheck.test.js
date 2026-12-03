import fs from "fs";
import path from "path";
import { CANNED_APPS } from "../../src/services/altAppCanned.js";
import { APP_TEMPLATES } from "../../src/services/altAppTemplates.js";
import { checkAppHtml } from "../../src/services/altAppCheck.js";
import { generateAppDraft } from "../../src/services/altAppStudio.js";

function page(script, extra = "") {
  return `<!DOCTYPE html><html lang="ko"><body>${extra}<script>${script}</script></body></html>`;
}

const entries = [{
  name: "entries",
  fields: [
    { key: "title", type: "string" },
    { key: "note", type: "string" },
  ],
}];

describe("앱 정적 검사", () => {
  test("기준 앱과 예제는 차단 규칙이 없다", () => {
    for (const app of Object.values(CANNED_APPS)) {
      const result = checkAppHtml(app.html, { collections: app.dataNeeds });
      expect(result.errors).toEqual([]);
    }
    for (const template of Object.values(APP_TEMPLATES)) {
      const result = checkAppHtml(template.html, { collections: template.collections });
      expect(result.errors).toEqual([]);
    }
    const examples = path.resolve(__dirname, "../../../docs/alt-app/examples");
    for (const file of ["booking.html", "request.html", "chat.html"]) {
      const html = fs.readFileSync(path.join(examples, file), "utf8");
      const id = file === "booking.html" ? "booking" : file === "chat.html" ? "chat" : "request";
      const result = checkAppHtml(html, { collections: APP_TEMPLATES[id].collections });
      expect(result.errors).toEqual([]);
    }
  });

  test("잘린 화면, 외부 자료, 직접 통신, 저장소, 비밀, 없는 SDK, 없는 기록 칸은 막는다", () => {
    const incomplete = checkAppHtml("<script src=\"evil.js\"></script>");
    expect(incomplete.errors.map((item) => item.rule)).toEqual(expect.arrayContaining([
      "html-incomplete",
      "ext-resource",
    ]));

    const network = checkAppHtml(page("fetch('https://evil.example/data')"));
    expect(network.errors.map((item) => item.rule)).toContain("net-call");

    const storage = checkAppHtml(page("localStorage.setItem('a','b')"));
    expect(storage.errors.map((item) => item.rule)).toContain("browser-storage");

    const secret = checkAppHtml(page("var api_key = \"sk-abcdefghijklmnopqrstuvwxyz\";"));
    expect(secret.errors.map((item) => item.rule)).toContain("secret-literal");
    expect(secret.errors.map((item) => item.message).join(" ")).not.toContain("sk-abcdefghijklmnopqrstuvwxyz");

    const unknown = checkAppHtml(page("altsis.db.query(); altsis.storage.list();"));
    expect(unknown.errors.map((item) => item.rule)).toContain("sdk-unknown");

    const missing = checkAppHtml(page("altsis.from('notes').insert({ title: 'a' });"), { collections: entries });
    expect(missing.errors.map((item) => item.rule)).toContain("collection-undeclared");
  });

  test("화면 이동과 선언 안 된 필드는 경고이고, 예외 주석은 경고에만 통한다", () => {
    const nav = checkAppHtml(page("location.href = '#next';"));
    expect(nav.errors).toEqual([]);
    expect(nav.warnings.map((item) => item.rule)).toContain("nav-escape");

    const allowed = checkAppHtml(page("// altsis-allow: 같은 문서 앵커\nlocation.href = '#next';"));
    expect(allowed.warnings.map((item) => item.rule)).not.toContain("nav-escape");

    const stillBlocked = checkAppHtml(page("// altsis-allow: 시험\nfetch('https://evil.example');"));
    expect(stillBlocked.errors.map((item) => item.rule)).toContain("net-call");

    const field = checkAppHtml(
      page("altsis.from('entries').insert({ title: 'a', memo: '숨은 칸' });"),
      { collections: entries }
    );
    expect(field.errors).toEqual([]);
    expect(field.warnings.map((item) => item.rule)).toContain("field-undeclared");
    expect(field.warnings.some((item) => item.message.includes("memo"))).toBe(true);
  });

  test("문자열과 주석 안의 금지어는 막지 않고, 기능 선언은 고친다", () => {
    const quoted = checkAppHtml(page("var note = \"please fetch('https://example.com') later\"; var ok = 1;"));
    expect(quoted.errors).toEqual([]);
    const commented = checkAppHtml(page("// fetch('https://example.com')\nvar ok = 1;"));
    expect(commented.errors).toEqual([]);

    const chart = checkAppHtml(page("new Chart(document.getElementById('c'), { type: 'bar', data: {} });"));
    expect(chart.errors).toEqual([]);
    expect(chart.html).toContain("data-libs=\"chart\"");
    expect(chart.autofixed.map((item) => item.rule)).toContain("capability-undeclared");

    const bracket = checkAppHtml(page("altsis[\"members\"]();\naltsis[\"ai\"][\"ask\"]('hi');"));
    expect(bracket.errors).toEqual([]);
    expect(bracket.needsMembers).toBe(true);
    expect(bracket.needsAi).toBe(true);
    expect(bracket.warnings.filter((item) => item.rule === "sdk-bracket")).toHaveLength(2);
    expect(bracket.autofixed.map((item) => item.rule)).toContain("capability-members-ai");

    const quotedCall = checkAppHtml(page("var s = `please do not fetch('/x')`;"));
    expect(quotedCall.errors).toEqual([]);
    const interpolated = checkAppHtml(page("var s = `go ${fetch('/x')}`;"));
    expect(interpolated.errors.map((item) => item.rule)).toContain("net-call");
    const commentedBracket = checkAppHtml(page("// altsis[\"members\"]()\nvar ok = 1;"));
    expect(commentedBracket.warnings.map((item) => item.rule)).not.toContain("sdk-bracket");
    expect(commentedBracket.needsMembers).toBe(false);
  });

  test("자동으로 고치면 다시 만들지 않고, 실패하면 이전 화면과 이유를 남긴다", async () => {
    const calls = [];
    const fixed = await generateAppDraft({
      message: "기록 요약",
      mode: "draft",
      generate: async (repairError) => {
        calls.push(repairError);
        return `<<<META>>>{"dataNeeds":[]}\n<<<HTML>>>\n${page("new Chart(document.getElementById('c'), { type: 'bar', data: {} });")}\n<<<END>>>`;
      },
    });
    expect(calls).toEqual([null]);
    expect(fixed.keptPrevious).toBeFalsy();
    expect(fixed.html).toContain("data-libs=\"chart\"");

    const repaired = [];
    const draft = await generateAppDraft({
      message: "독서 기록장",
      mode: "draft",
      generate: async (repairError) => {
        repaired.push(repairError);
        if (!repairError) return "<<<HTML>>>\n<script src=\"evil.js\"></script>\n<<<END>>>";
        return `<<<META>>>{"title":"독서 기록장","dataNeeds":${JSON.stringify(CANNED_APPS.reading.dataNeeds)}}\n<<<HTML>>>\n${CANNED_APPS.reading.html}\n<<<END>>>`;
      },
    });
    expect(repaired).toHaveLength(2);
    expect(repaired[1]).toContain("[ext-resource]");
    expect(draft.html).toContain("독서 기록장");
    expect(draft.keptPrevious).toBeFalsy();

    const kept = await generateAppDraft({
      message: "퀴즈",
      currentHtml: "<html><body><p>이전</p></body></html>",
      mode: "draft",
      generate: async () => "<<<HTML>>>\n<script src=\"evil.js\"></script>\n<<<END>>>",
    });
    expect(kept.keptPrevious).toBe(true);
    expect(kept.html).toContain("이전");
    expect(kept.html).not.toContain("evil.js");
    expect(kept.reply).toContain("[ext-resource]");
    expect(kept.check.errors.some((item) => item.rule === "ext-resource")).toBe(true);
  });

  test("너무 긴 화면은 자르지 않고 고치기를 거절한다", async () => {
    const calls = [];
    const kept = await generateAppDraft({
      message: "글자를 키워 줘",
      mode: "edit",
      currentHtml: `<html><body>${"가".repeat(120001)}</body></html>`,
      generate: async () => {
        calls.push(true);
        return "";
      },
    });
    expect(calls).toEqual([]);
    expect(kept.keptPrevious).toBe(true);
    expect(kept.reply).toContain("너무 커서");
    expect(kept.html.length).toBeGreaterThan(120000);
  });
});
