/**
 * 규칙·SDK 원본으로 한글 규칙서, 타입, 외부 에이전트 스타터를 다시 쓴다.
 * 테스트가 생성 결과와 저장소 파일을 비교한다.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { renderAgentsMd } from "../src/services/altAppRules.js";
import { renderAltsisDts } from "../src/services/altAppSdkSpec.js";
import {
  STARTER_HTML,
  renderStarterReadme,
  starterManifestText,
  starterMockSource,
} from "../src/services/altAppStarter.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dts = renderAltsisDts();
const agents = renderAgentsMd();
const mockPath = "frontend/src/pages/boards/altBoard/altApp/mockAltsis.ts";
const starterMock = starterMockSource(fs.readFileSync(path.join(repoRoot, mockPath), "utf8"));
const files = [
  ["docs/alt-app/AGENTS.md", agents],
  ["docs/alt-app/sdk.d.ts", dts],
  ["frontend/src/pages/boards/altBoard/altApp/altsis-app.d.ts", dts],
  ["docs/alt-app/starter/AGENTS.md", agents],
  ["docs/alt-app/starter/sdk.d.ts", dts],
  ["docs/alt-app/starter/index.html", STARTER_HTML],
  ["docs/alt-app/starter/altsis-app.json", starterManifestText()],
  ["docs/alt-app/starter/mockAltsis.ts", starterMock],
  ["docs/alt-app/starter/README.md", renderStarterReadme()],
];

for (const [rel, body] of files) {
  const file = path.join(repoRoot, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}
