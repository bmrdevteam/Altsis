/**
 * 이음오피스에서 발표에 쓰는 파일만 deck/ieum으로 가져온다. 새 판을 받을 때만 손으로 돌린다.
 *   node deck/sync.js <ieumoffice를 받아 둔 폴더>
 * 어느 파일이 필요한지는 묶음을 한 번 만들어 보고 안다. 가져온 파일은 고치지 않는다(바꿀 것은 bundle.js에).
 */
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");
const { deckOptions } = require("./bundle");

const from = process.argv[2] && path.resolve(process.argv[2]);
if (!from) throw new Error("ieumoffice 폴더를 적어 주세요: node deck/sync.js <폴더>");
const to = path.join(__dirname, "ieum");

const main = async () => {
  const { metafile } = await esbuild.build(deckOptions(from, { write: false, outfile: "deck.js" }));
  const files = Object.keys(metafile.inputs)
    .map((file) => path.resolve(file.replace(/^raw:/, "")))
    .filter((file) => file.startsWith(from + path.sep) && !file.includes("node_modules"))
    .map((file) => path.relative(from, file));
  const packages = new Set(files.map((file) => /^packages\/[^/]+/.exec(file)?.[0]).filter(Boolean));
  // 이름만 쓰는(type) 파일은 묶음에 들지 않는다. 읽을 때 필요하므로 함께 둔다.
  const types = ["apps/slides/src/shared/ipc.ts", "apps/slides/src/renderer/action-context.ts", "packages/pptx-ops/src/raw.d.ts"];
  fs.rmSync(path.join(to, "packages"), { recursive: true, force: true });
  fs.rmSync(path.join(to, "apps"), { recursive: true, force: true });
  for (const file of new Set([...files, ...types, ...[...packages].map((dir) => `${dir}/package.json`), "LICENSE", "NOTICE"])) {
    fs.mkdirSync(path.dirname(path.join(to, file)), { recursive: true });
    fs.copyFileSync(path.join(from, file), path.join(to, file));
  }
  const commit = execFileSync("git", ["-C", from, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  fs.writeFileSync(path.join(to, "VERSION"), `https://github.com/pblsketch/ieumoffice ${commit}\n`);
  console.log(`${files.length}개 파일, ${commit.slice(0, 9)}`);
};
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
