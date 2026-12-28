/**
 * 한글 파일을 보고 고치는 라이브러리(frontend/hwp)를 public/hwp-lib/<버전>/에 푼다. 쓰는 곳은 components/hwp/.
 * Run from frontend via prestart / prebuild / pretest. 만든 파일은 저장소에 넣지 않는다.
 *
 * - 필요할 때만 받도록 앱 묶음에 넣지 않는다. 배포된 파일은 오래 저장되므로 주소에 버전을 넣는다.
 * - 엔진(rhwp.bin)은 CDN이 저절로 압축하는 크기(10MB)를 넘어 미리 gzip으로 둔다. 푸는 일은 받는 쪽이 한다.
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { unpack } = require("../hwp/pack");

const root = path.resolve(__dirname, "..");
const from = path.join(root, "hwp");
const out = path.join(root, "public/hwp-lib");
const { version } = JSON.parse(fs.readFileSync(path.join(root, "src/components/hwp/version.json"), "utf8"));
const to = path.join(out, version);
/** 다 푼 뒤에 남기는 표시. 있으면 다시 풀지 않는다. */
const done = path.join(to, ".done");

if (fs.existsSync(done)) {
  console.log(`hwp-lib: ${version} (그대로)`);
} else {
  const put = (name, bytes) => {
    const file = path.join(to, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  };
  fs.rmSync(out, { recursive: true, force: true });
  unpack(zlib.brotliDecompressSync(fs.readFileSync(path.join(from, "studio.br")))).forEach((bytes, name) => put(name, bytes));
  put("rhwp.bin", zlib.gzipSync(zlib.brotliDecompressSync(fs.readFileSync(path.join(from, "engine.br")))));
  for (const name of fs.readdirSync(path.join(from, "fonts"))) put(`studio/fonts/${name}`, fs.readFileSync(path.join(from, "fonts", name)));
  put(".done", version);
  console.log(`hwp-lib: ${version}`);
}
