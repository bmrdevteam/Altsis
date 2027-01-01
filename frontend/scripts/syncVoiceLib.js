/**
 * 말로 쓰기의 엔진과 모델(frontend/voice)을 public/voice-lib에 둔다. 쓰는 곳은 src/components/voice/.
 * Run from frontend via prestart / prebuild / pretest. 만든 파일은 저장소에 넣지 않는다.
 *
 * - 말로 쓰기를 처음 누를 때만 받도록 앱 묶음에 넣지 않는다.
 * - 이름에 내용의 지문을 넣는다. 브라우저가 받아 둔 파일은 내용이 바뀐 것만 다시 받는다(worker.js).
 * - 파일을 바꿨으면 `node scripts/syncVoiceLib.js --stamp`로 src/components/voice/files.json을 다시 쓴다.
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const from = path.join(root, "voice");
const list = path.join(root, "src/components/voice/files.json");
const out = path.join(root, "public/voice-lib");
const SOURCES = { model: "ko.bin", vad: "vad.bin", engine: "engine.wasm", relaxed: "engine-relaxed.wasm", worker: "worker.js", mic: "mic.js" };

const read = Object.entries(SOURCES).map(([key, source]) => {
  const body = fs.readFileSync(path.join(from, source));
  const { name, ext } = path.parse(source);
  const print = crypto.createHash("sha256").update(body).digest("hex").slice(0, 10);
  return { key, body, name: `${name}-${print}${ext}`, bytes: body.length };
});
const files = Object.fromEntries(read.map(({ key, name, bytes }) => [key, { name, bytes }]));
const text = `${JSON.stringify(files, null, 2)}\n`;

if (process.argv.includes("--stamp")) fs.writeFileSync(list, text);
if (fs.readFileSync(list, "utf8") !== text) {
  console.error("voice-lib: frontend/voice의 파일이 files.json과 다릅니다. node scripts/syncVoiceLib.js --stamp");
  process.exit(1);
}
fs.mkdirSync(out, { recursive: true });
const names = new Set(read.map(({ name }) => name));
fs.readdirSync(out).filter((name) => !names.has(name)).forEach((name) => fs.rmSync(path.join(out, name), { recursive: true }));
read.forEach(({ name, body, bytes }) => {
  const file = path.join(out, name);
  if (!fs.existsSync(file) || fs.statSync(file).size !== bytes) fs.writeFileSync(file, body);
});
console.log(`voice-lib: ${files.model.name}`);
