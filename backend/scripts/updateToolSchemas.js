/**
 * 도구 스키마 기준 파일을 레지스트리에서 다시 씁니다(#869).
 * 계약 테스트(contract.test.js)는 도구마다 src/alter/tools/__tests__/schemas/<도구>.json과 스키마를 비교합니다.
 *
 *   npm run tool-schemas -- write_post        # 그 도구 하나만
 *   npm run tool-schemas                      # 전체(등록되지 않은 도구의 파일은 지움)
 *
 * 스키마를 일부러 바꾼 PR에서만 실행하고, 바뀐 파일을 함께 올립니다.
 */
// 모델을 불러오는 레지스트리가 쓰는 테스트용 환경 값(jest setupFiles와 같은 파일).
import "../env.js";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { listTools } from "../src/alter/tools/registry.js";

const DIR = join(process.cwd(), "src/alter/tools/__tests__/schemas");
const wanted = process.argv.slice(2);
const tools = listTools();
const known = new Set(tools.map((tool) => tool.name));
const unknown = wanted.filter((name) => !known.has(name));
if (unknown.length) {
  console.error(`등록되지 않은 도구: ${unknown.join(", ")}`);
  process.exit(1);
}

mkdirSync(DIR, { recursive: true });
const picked = wanted.length ? tools.filter((tool) => wanted.includes(tool.name)) : tools;
for (const tool of picked) {
  writeFileSync(join(DIR, `${tool.name}.json`), `${JSON.stringify(tool.parameters, null, 2)}\n`);
}
if (!wanted.length) {
  for (const file of readdirSync(DIR)) {
    if (file.endsWith(".json") && !known.has(file.slice(0, -5))) rmSync(join(DIR, file));
  }
}
console.log(`도구 스키마 ${picked.length}개를 썼습니다.`);
process.exit(0);
