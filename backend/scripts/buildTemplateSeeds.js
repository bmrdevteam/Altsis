/**
 * 기본 템플릿 가운데 스크립트로 만드는 파일을 다시 만든다(#2809, #2825).
 *
 *   cd backend && npm run build-template-seeds            # backend/seed/templates/ 에 쓴다
 *   cd backend && npm run build-template-seeds -- --check # 쓰지 않고, 저장소의 파일과 다르면 실패한다
 *
 * 정의는 `scripts/lib/templateSeeds/`에 있다. 고칠 때는 JSON을 손으로 고치지 말고 정의를 고친 뒤 이 스크립트를 돌린다
 * (`tests/services/templateSeedLinks.test.js`가 파일과 정의가 같은지 본다). 서버나 DB에 닿지 않는다.
 *
 * 정의에서 빠진 파일은 지운다. 바꾸거나 지우는 파일의 이름과 지문은 먼저 `backend/seed/past-templates.json`에 적는다 —
 * 소유자가 이미 넣은 옛 기본 템플릿을 찾아 정리할 수 있게(lib/templateSeeds/past.js).
 */
import { promises as fs } from "fs";
import { join } from "path";
import { PAST_TEMPLATES_FILE, TEMPLATE_SEED_FOLDER } from "./lib/templateSeeds/constants.js";
import { HAND_KEPT_FILES, PROJECT_PACK_FILE, buildTemplateSeedFiles, seedFileText } from "./lib/templateSeeds/index.js";
import { rememberTemplates } from "./lib/templateSeeds/past.js";

const TEMPLATE_SEED_DIR = join(process.cwd(), TEMPLATE_SEED_FOLDER);
const PAST_PATH = join(process.cwd(), PAST_TEMPLATES_FILE);

const check = process.argv.includes("--check");
const names = (await fs.readdir(TEMPLATE_SEED_DIR)).filter((name) => name.endsWith(".json")).sort();
const before = new Map(await Promise.all(names.map(async (name) => [name, await fs.readFile(join(TEMPLATE_SEED_DIR, name), "utf8")])));

const files = buildTemplateSeedFiles(JSON.parse(before.get(PROJECT_PACK_FILE)));
const dropped = names.filter((name) => !(name in files) && !HAND_KEPT_FILES.includes(name));
const changed = Object.keys(files).filter((name) => before.get(name) !== seedFileText(files[name]));
for (const name of Object.keys(files)) console.log(`${changed.includes(name) ? (check ? "다름" : "씀") : "같음"}  ${name}`);
for (const name of dropped) console.log(`${check ? "남음" : "지움"}  ${name}`);

if (check) {
  if (changed.length + dropped.length > 0) {
    console.error("기본 템플릿 파일이 정의와 다릅니다. npm run build-template-seeds 로 다시 만드세요.");
    process.exit(1);
  }
} else {
  const leaving = [...changed, ...dropped].filter((name) => before.has(name)).map((name) => JSON.parse(before.get(name)));
  const past = rememberTemplates(JSON.parse(await fs.readFile(PAST_PATH, "utf8")), leaving);
  await fs.writeFile(PAST_PATH, seedFileText(past));
  await Promise.all(changed.map((name) => fs.writeFile(join(TEMPLATE_SEED_DIR, name), seedFileText(files[name]))));
  await Promise.all(dropped.map((name) => fs.unlink(join(TEMPLATE_SEED_DIR, name))));
}
