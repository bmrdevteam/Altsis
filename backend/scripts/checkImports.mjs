/**
 * 서버가 켜질 때 읽는 파일(컨트롤러·라우트·서비스)을 모두 한 번씩 불러 본다.
 * 파일 맨 위에서 바로 터지는 코드(예: 함수 밖에 들어간 req 사용)는 Jest가 그 파일을 안 읽으면
 * 잡히지 않아, 배포 뒤 서버가 켜지자마자 죽었다(2026-12-11). 커밋 전에 이 검사를 돌린다.
 */
import { readdirSync } from "fs";
import { join, resolve } from "path";
import { pathToFileURL } from "url";

// 평가 스크립트와 같이 앱 환경 파일과 기본값을 채운다(세션 비밀값 등이 없으면 미들웨어가 못 뜬다).
const { prepareEvalEnv } = await import(pathToFileURL(resolve(process.cwd(), "src/alter/eval/prepareEvalEnv.js")).href);
prepareEvalEnv(false, { shellNodeEnv: process.env.NODE_ENV });
const root = resolve(process.cwd(), "src");
const dirs = ["controllers", "routes", "services", "middleware"];
let failed = 0;
for (const dir of dirs) {
  for (const name of readdirSync(join(root, dir))) {
    if (!name.endsWith(".js") || name.endsWith(".test.js")) continue;
    const file = join(root, dir, name);
    try {
      await import(pathToFileURL(file).href);
    } catch (err) {
      failed += 1;
      console.error(`FAIL ${dir}/${name}: ${err.message}`);
    }
  }
}
console.log(failed ? `import check: ${failed} failed` : "import check: ok");
process.exit(failed ? 1 : 0);
