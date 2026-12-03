import fs from "fs";
import path from "path";
import { bridgeMethods, BRIDGE_METHODS, SDK_CALLS } from "../../src/services/altAppSdkSpec.js";
import { buildAlterSystem, buildRulesPayload, renderAgentsMd, RULES_VERSION } from "../../src/services/altAppRules.js";
import { renderAltsisDts } from "../../src/services/altAppSdkSpec.js";
import {
  STARTER_HTML,
  renderStarterReadme,
  starterManifestText,
  starterMockSource,
} from "../../src/services/altAppStarter.js";

const repoRoot = path.resolve(__dirname, "../../..");

describe("앱 규칙 문서 동기화", () => {
  test("생성 문서가 저장소 파일과 같다", () => {
    const agents = fs.readFileSync(path.join(repoRoot, "docs/alt-app/AGENTS.md"), "utf8");
    const sdk = fs.readFileSync(path.join(repoRoot, "docs/alt-app/sdk.d.ts"), "utf8");
    const types = fs.readFileSync(
      path.join(repoRoot, "frontend/src/pages/boards/altBoard/altApp/altsis-app.d.ts"),
      "utf8"
    );
    expect(agents).toBe(renderAgentsMd());
    expect(sdk).toBe(renderAltsisDts());
    expect(types).toBe(renderAltsisDts());
    expect(agents).toContain("직접 고치지 마세요");
    expect(agents).toContain(RULES_VERSION);

    const starter = path.join(repoRoot, "docs/alt-app/starter");
    expect(fs.readFileSync(path.join(starter, "AGENTS.md"), "utf8")).toBe(renderAgentsMd());
    expect(fs.readFileSync(path.join(starter, "sdk.d.ts"), "utf8")).toBe(renderAltsisDts());
    expect(fs.readFileSync(path.join(starter, "index.html"), "utf8")).toBe(STARTER_HTML);
    expect(fs.readFileSync(path.join(starter, "altsis-app.json"), "utf8")).toBe(starterManifestText());
    expect(fs.readFileSync(path.join(starter, "README.md"), "utf8")).toBe(renderStarterReadme());
    const frontendMock = fs.readFileSync(
      path.join(repoRoot, "frontend/src/pages/boards/altBoard/altApp/mockAltsis.ts"),
      "utf8"
    );
    expect(fs.readFileSync(path.join(starter, "mockAltsis.ts"), "utf8")).toBe(starterMockSource(frontendMock));
    expect(fs.readFileSync(path.join(starter, "README.md"), "utf8")).toContain("altsis-app-check.mjs");
  });

  test("브리지 메서드와 목 표면이 명세와 같다", () => {
    const bridge = fs.readFileSync(
      path.join(repoRoot, "frontend/src/pages/boards/altBoard/altApp/altAppBridge.ts"),
      "utf8"
    );
    const block = bridge.match(/export const ALT_APP_METHODS = \[([\s\S]*?)\] as const/);
    const methods = [...block[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    expect(methods).toEqual(BRIDGE_METHODS);
    expect(bridgeMethods()).toEqual(BRIDGE_METHODS);
    const declared = new Set(SDK_CALLS.map((call) => call.bridge).filter(Boolean));
    expect(new Set(BRIDGE_METHODS)).toEqual(declared);

    const mock = fs.readFileSync(
      path.join(repoRoot, "frontend/src/pages/boards/altBoard/altApp/mockAltsis.ts"),
      "utf8"
    );
    for (const snippet of ["context:", "members:", "ask:", "camera:", "geo:", "notify:", "remind:", "subscribe:"]) {
      expect(mock).toContain(snippet);
    }
  });

  test("시스템 프롬프트는 영어이고 규칙 원본에서 나온다", () => {
    const reading = buildAlterSystem("독서 기록장을 만들어 줘");
    const asked = buildAlterSystem("멤버 명단을 보여주고 날씨를 물어봐 줘");
    expect(reading).toContain("file, relation");
    expect(reading).toContain("altsis.from(name).update");
    expect(reading).toContain("localStorage");
    expect(reading).toContain("Before you finish:");
    expect(reading).not.toMatch(/^당신은/m);
    expect(reading).not.toContain("capabilities includes \"members\"");
    expect(asked).toContain("capabilities includes \"members\"");
    expect(asked).toContain("altsis.api.fetch");
    expect(reading.length).toBeLessThan(8000);

    const payload = buildRulesPayload();
    expect(payload.sdkVersion).toBe("1");
    expect(payload.rulesVersion).toBe(RULES_VERSION);
    expect(payload.rules).toBe(renderAgentsMd());
    expect(payload.blocking).toContain("ext-resource");
    expect(payload.blocking).toContain("collection-undeclared");
    expect(payload.blocking).not.toContain("nav-escape");
    expect(payload.blocking).not.toContain("field-undeclared");
    expect(payload.warnings).toEqual(expect.arrayContaining(["nav-escape", "field-undeclared"]));
    expect(payload.limits.htmlBytes).toBe(2 * 1024 * 1024);
    expect(payload.sdk.some((call) => call.name === "from.update")).toBe(true);
    const secret = process.env.OPENAI_API_KEY;
    if (secret) {
      expect(reading).not.toContain(secret);
      expect(JSON.stringify(payload)).not.toContain(secret);
    }
  });
});
