/**
 * 규칙·SDK 원본으로 한글 규칙서와 타입 선언을 다시 쓴다.
 * 테스트가 생성 결과와 저장소 파일을 비교한다.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { renderAgentsMd } from "../src/services/altAppRules.js";
import { renderAltsisDts } from "../src/services/altAppSdkSpec.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dts = renderAltsisDts();
const files = [
  ["docs/alt-app/AGENTS.md", renderAgentsMd()],
  ["docs/alt-app/sdk.d.ts", dts],
  ["frontend/src/pages/boards/altBoard/altApp/altsis-app.d.ts", dts],
];

for (const [rel, body] of files) {
  fs.writeFileSync(path.join(repoRoot, rel), body);
}
