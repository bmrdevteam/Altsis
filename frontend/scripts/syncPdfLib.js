/**
 * PDF를 그리는 라이브러리(pdfjs-dist)를 public/pdf-lib/<버전>/에 둔다. 쓰는 곳은 components/drive/file/pdfThumb.ts.
 * Run from frontend via prestart / prebuild / pretest. 만든 파일은 저장소에 넣지 않는다.
 *
 * - 필요할 때만 받도록 앱 묶음에 넣지 않는다. 글꼴이 들지 않은 한글 PDF는 cmaps·standard_fonts도 있어야 글자가 나온다.
 * - 배포하는 곳이 .mjs의 형식 이름을 모를 수 있어 .js로 둔다. 배포된 파일은 오래 저장되므로 주소에 버전을 넣는다.
 */
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const from = path.join(root, "node_modules/pdfjs-dist");
const out = path.join(root, "public/pdf-lib");

if (!fs.existsSync(from)) {
  console.warn("pdf-lib: 패키지가 없어 건너뜀");
} else {
  const { version } = require(path.join(from, "package.json"));
  const to = path.join(out, version);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  for (const name of ["pdf", "pdf.worker"]) fs.copyFileSync(path.join(from, `legacy/build/${name}.min.mjs`), path.join(to, `${name}.js`));
  for (const name of ["cmaps", "standard_fonts"]) fs.cpSync(path.join(from, name), path.join(to, name), { recursive: true });
  console.log(`pdf-lib: ${version}`);
}
