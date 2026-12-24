/**
 * Alter 화면 글의 문장 표(src/alter/core/saying*.js)에서 화면 사전의 say·read·think 갈래를 만든다.
 *   npm run sync-sayings            사전(frontend/src/i18n/locales/<ko|en>/alter.json)을 고쳐 쓴다
 *   npm run sync-sayings -- --check 고치지 않고, 어긋나 있으면 1로 끝난다
 * 만든 사전은 저장소에 함께 커밋한다(프런트는 따로 빌드되어 backend/를 읽지 않는다).
 * 표와 사전이 같은지는 src/alter/tools/__tests__/sayingDictionary.test.js가 본다.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { SYNC_HINT, localesDirFrom, sayingLocaleStates } from "./lib/sayingLocales.js";

const check = process.argv.includes("--check");
let stale = 0;
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const { file, now, next } of sayingLocaleStates(localesDirFrom(backendDir))) {
  const name = path.relative(process.cwd(), file);
  if (now === next) {
    process.stdout.write(`syncSayings: ${name} 그대로\n`);
    continue;
  }
  stale += 1;
  if (check) process.stderr.write(`syncSayings: ${name} 어긋남\n`);
  else {
    fs.writeFileSync(file, next, "utf8");
    process.stdout.write(`syncSayings: ${name} 고쳐 씀\n`);
  }
}
if (check && stale) {
  process.stderr.write(`${SYNC_HINT}\n`);
  process.exit(1);
}
