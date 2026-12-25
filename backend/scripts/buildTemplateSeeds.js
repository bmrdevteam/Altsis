/**
 * 기본 템플릿 가운데 스크립트로 만드는 파일을 다시 만든다(#2809, #2825).
 *
 *   cd backend && npm run build-template-seeds            # backend/seed/templates/ 에 쓴다
 *   cd backend && npm run build-template-seeds -- --check # 쓰지 않고, 저장소의 파일과 다르면 실패한다
 *
 * 출력 양식과 보드·보드 문서 템플릿의 정의는 `scripts/lib/templateSeeds/`에 있다. 고칠 때는 JSON을 손으로 고치지 말고 정의를 고친 뒤 이 스크립트를 돌린다
 * (`tests/services/templateSeedLinks.test.js`가 파일과 정의가 같은지 본다). 서버나 DB에 닿지 않는다.
 */
import { promises as fs } from "fs";
import { join } from "path";
import { TEMPLATE_SEED_FOLDER } from "./lib/templateSeeds/constants.js";
import { PROJECT_PACK_FILE, buildTemplateSeedFiles, seedFileText } from "./lib/templateSeeds/index.js";

const TEMPLATE_SEED_DIR = join(process.cwd(), TEMPLATE_SEED_FOLDER);

const check = process.argv.includes("--check");
const read = (name) => fs.readFile(join(TEMPLATE_SEED_DIR, name), "utf8").catch(() => null);

const readJson = async (name) => JSON.parse(await fs.readFile(join(TEMPLATE_SEED_DIR, name), "utf8"));

// 보드 템플릿은 저장소의 낱개 보드 활동 파일에서 활동을 가져온다.
const seedNames = (await fs.readdir(TEMPLATE_SEED_DIR)).filter((name) => name.endsWith(".json")).sort();
const files = buildTemplateSeedFiles(await readJson(PROJECT_PACK_FILE), await Promise.all(seedNames.map(readJson)));
let stale = 0;
for (const [name, file] of Object.entries(files)) {
  const text = seedFileText(file);
  const same = (await read(name)) === text;
  if (!same) stale += 1;
  if (!same && !check) await fs.writeFile(join(TEMPLATE_SEED_DIR, name), text);
  console.log(`${same ? "같음" : check ? "다름" : "씀"}  ${name}`);
}
if (check && stale > 0) {
  console.error("기본 템플릿 파일이 정의와 다릅니다. npm run build-template-seeds 로 다시 만드세요.");
  process.exit(1);
}
