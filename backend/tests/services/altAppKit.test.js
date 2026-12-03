import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { CANNED_APPS } from "../../src/services/altAppCanned.js";
import {
  appsFromRecorded,
  referenceApps,
  reviewApps,
  summarizeReviews,
} from "../../src/services/altAppEval.js";
import { formatReview, reviewLocalHtml } from "../../src/services/altAppKit.js";

const backendRoot = path.resolve(__dirname, "../..");
const checkScript = path.join(backendRoot, "scripts/altsis-app-check.mjs");
const evalScript = path.join(backendRoot, "scripts/evalAppStudio.js");
const SECRET = "sk-abcdefghijklmnopqrstuvwxyz012345";

function run(script, args, extraEnv = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: backendRoot,
    encoding: "utf8",
    env: { ...process.env, OPENAI_API_KEY: SECRET, ...extraEnv },
  });
}

function writePage(dir, name, html, manifest) {
  fs.mkdirSync(dir, { recursive: true });
  const htmlPath = path.join(dir, name);
  fs.writeFileSync(htmlPath, html);
  if (manifest) fs.writeFileSync(path.join(dir, "altsis-app.json"), JSON.stringify(manifest));
  return htmlPath;
}

const page = (body) => `<!DOCTYPE html><html lang="ko"><body><main class="page">${body}</main></body></html>`;

describe("앱 검사 CLI와 평가", () => {
  test("스타터는 막히는 문제가 없고 같은 검사기를 쓴다", () => {
    const starter = path.resolve(backendRoot, "../docs/alt-app/starter");
    const result = run(checkScript, [starter]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("막히는 문제와 경고가 없습니다.");
    expect(result.stdout).not.toContain(SECRET);
    expect(result.stderr).not.toContain(SECRET);

    const json = run(checkScript, [starter, "--json"]);
    const body = JSON.parse(json.stdout);
    expect(body.ok).toBe(true);
    expect(body.html).toBeUndefined();
    expect(body.errors).toEqual([]);
  });

  test("막히는 문제는 종료 코드 1과 한글 고치는 말을 내고 비밀 값은 출력하지 않는다", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "altsis-check-"));
    const htmlPath = writePage(
      dir,
      "index.html",
      `<script src="https://evil.example/app.js"></script><script>var api_key = "${SECRET}";</script>`
    );
    const result = run(checkScript, [htmlPath]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("[ext-resource]");
    expect(result.stdout).toContain("[secret-literal]");
    expect(result.stdout).toContain("번째 줄");
    expect(result.stdout).toContain("data-libs");
    expect(result.stdout).not.toContain(SECRET);
    expect(result.stderr).not.toContain(SECRET);
    expect(JSON.stringify(result.stdout)).not.toContain(SECRET);

    const warned = writePage(
      dir,
      "warn.html",
      page("<script>location.href = '#next';</script>"),
      { collections: [] }
    );
    const warning = run(checkScript, [warned, path.join(dir, "altsis-app.json")]);
    expect(warning.status).toBe(0);
    expect(warning.stdout).toContain("[nav-escape]");
    expect(warning.stdout).toContain("같은 문서");
  });

  test("기준 앱은 통과하고 기록된 출력만 규칙별로 센다", () => {
    const source = fs.readFileSync(evalScript, "utf8");
    expect(source).not.toMatch(/openai|OPENAI|chat\/completions/i);
    expect(fs.readFileSync(path.join(backendRoot, "src/services/altAppEval.js"), "utf8")).not.toMatch(/openai|OPENAI/i);

    const repoRoot = path.resolve(backendRoot, "..");
    const baseline = summarizeReviews(reviewApps(referenceApps(repoRoot)));
    expect(baseline.blockedApps).toBe(0);
    expect(baseline.passedApps).toBe(baseline.apps);
    expect(baseline.apps).toBeGreaterThanOrEqual(Object.keys(CANNED_APPS).length);
    const external = baseline.rules.find((rule) => rule.id === "ext-resource");
    expect(external.block).toBe(0);
    expect(external.pass).toBe(baseline.apps);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "altsis-eval-"));
    const recorded = path.join(dir, "recorded.json");
    fs.writeFileSync(recorded, JSON.stringify([
      {
        name: "깨진 초안",
        html: `<script src="https://evil.example/app.js"></script><script>var api_key = "${SECRET}";</script>`,
        collections: [],
      },
    ]));
    const result = run(evalScript, ["--recorded", recorded]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("ext-resource 통과");
    expect(result.stdout).toMatch(/ext-resource 통과 \d+ 막힘 [1-9]/);
    expect(result.stdout).toContain("깨진 초안");
    expect(result.stdout).not.toContain(SECRET);
    expect(result.stderr).not.toContain(SECRET);

    const json = JSON.parse(run(evalScript, ["--recorded", recorded, "--json"]).stdout);
    expect(json.blockedApps).toBe(1);
    expect(json.rules.find((rule) => rule.id === "secret-literal").block).toBeGreaterThan(0);
    expect(JSON.stringify(json)).not.toContain(SECRET);

    const only = appsFromRecorded([{ html: page("<script>fetch('/x')</script>"), collections: [] }]);
    const summary = summarizeReviews(reviewApps(only));
    expect(summary.rules.find((rule) => rule.id === "net-call").block).toBeGreaterThan(0);
    expect(formatReview(reviewLocalHtml(only[0].html, [])).includes(SECRET)).toBe(false);
  });

  test("없는 파일은 종료 코드 2이고 파일 내용은 출력하지 않는다", () => {
    const missing = run(checkScript, [path.join(os.tmpdir(), "없는-앱.html")]);
    expect(missing.status).toBe(2);
    expect(missing.stderr).toContain("파일을 찾지 못했습니다.");
    expect(missing.stdout).toBe("");
  });
});
