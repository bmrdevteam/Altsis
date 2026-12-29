/**
 * Alter 웹 앱 라이브러리(src/layout/navbar/alterUi/alterLibs.json)를 public/alter-lib/에 둔다.
 * Run from frontend via prestart / prebuild / pretest.
 *
 * - 저장소에 함께 두는 파일(우리가 만든 app@1 스타일 묶음)은 그대로 둔다.
 * - 설치된 패키지에서 가져오는 파일(node_modules)은 여기서 복사한다. 그래서 판은 yarn.lock이 고정한다.
 * - 막힌 창은 바깥 글꼴을 못 부르므로(font-src data:), CSS가 부르는 woff2 글꼴은 data: 주소로 넣는다.
 *   woff·ttf 대체 글꼴은 뺀다(요즘 브라우저는 모두 woff2를 읽는다).
 * - 배포된 목록(libs.json, from 빼고)을 함께 둔다. 배포 전에 열린 탭도 모르는 이름이 나오면 이 목록을 다시 읽는다(alterLibs.ts).
 * 패키지가 없으면(설치 전) 그 라이브러리만 건너뛰고 알린다. 화면은 못 불러온 라이브러리를 앱 안 오류로 알린다.
 */
const fs = require("fs");
const path = require("path");

const frontendRoot = path.resolve(__dirname, "..");
const outRoot = path.join(frontendRoot, "public", "alter-lib");
const libs = require(path.join(frontendRoot, "src/layout/navbar/alterUi/alterLibs.json"));

const inlineWoff2 = (css, cssDir) =>
  css.replace(/src:\s*([^;}]+)/g, (whole, sources) => {
    const woff2 = /url\(([^)]+\.woff2)\)\s*format\(["']?woff2["']?\)/.exec(sources);
    if (!woff2) return whole;
    const file = path.join(cssDir, woff2[1].replace(/["']/g, ""));
    if (!fs.existsSync(file)) return whole;
    const data = fs.readFileSync(file).toString("base64");
    return `src:url(data:font/woff2;base64,${data}) format("woff2")`;
  });

let copied = 0;
const missing = [];
for (const [name, lib] of Object.entries(libs)) {
  for (const file of lib.files) {
    if (!file.from) continue; // 저장소에 함께 두는 파일
    const source = path.join(frontendRoot, "node_modules", file.from);
    const target = path.join(outRoot, file.path);
    if (!fs.existsSync(source)) {
      missing.push(`${name}: ${file.from}`);
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (file.kind === "style") {
      fs.writeFileSync(target, inlineWoff2(fs.readFileSync(source, "utf8"), path.dirname(source)));
    } else {
      fs.copyFileSync(source, target);
    }
    copied += 1;
  }
}
const catalog = Object.fromEntries(
  Object.entries(libs).map(([name, lib]) => [name, { files: lib.files.map(({ path: filePath, kind }) => ({ path: filePath, kind })) }]),
);
fs.mkdirSync(outRoot, { recursive: true });
fs.writeFileSync(path.join(outRoot, "libs.json"), `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`alter-lib: ${copied} files + libs.json`);
if (missing.length) console.warn(`alter-lib: 패키지가 없어 건너뜀\n  ${missing.join("\n  ")}`);
