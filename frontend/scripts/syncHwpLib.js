/**
 * 한글 파일을 그리는 라이브러리(@rhwp/core)를 public/hwp-lib/<버전>/에 둔다. 쓰는 곳은 components/drive/file/hwpPages.ts.
 * Run from frontend via prestart / prebuild / pretest. 만든 파일은 저장소에 넣지 않는다.
 *
 * - 필요할 때만 받도록 앱 묶음에 넣지 않는다. 배포된 파일은 오래 저장되므로 주소에 버전을 넣는다.
 * - wasm(12MB)은 CDN이 저절로 압축하는 크기(10MB)를 넘어 미리 압축해 둔다(4MB). 푸는 일은 hwpWorker.js가 한다.
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const from = path.join(root, "node_modules/@rhwp/core");
const out = path.join(root, "public/hwp-lib");

if (!fs.existsSync(from)) {
  console.warn("hwp-lib: 패키지가 없어 건너뜀");
} else {
  const { version } = require(path.join(from, "package.json"));
  const to = path.join(out, version);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  fs.writeFileSync(path.join(to, "rhwp.bin"), zlib.gzipSync(fs.readFileSync(path.join(from, "rhwp_bg.wasm"))));
  for (const name of ["rhwp.js", "LICENSE"]) fs.copyFileSync(path.join(from, name), path.join(to, name));
  fs.copyFileSync(path.join(__dirname, "hwpWorker.js"), path.join(to, "worker.js"));
  console.log(`hwp-lib: ${version}`);
}
