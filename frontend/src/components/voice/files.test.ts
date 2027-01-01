/** 엔진 파일을 바꾸고 files.json을 잊으면 브라우저가 옛 파일을 쓴다 */
import { createHash } from "crypto";
import { readFileSync } from "fs";
import { join } from "path";
import files from "./files.json";

const SOURCES: Record<keyof typeof files, string> = { model: "ko.bin", vad: "vad.bin", engine: "engine.wasm", relaxed: "engine-relaxed.wasm", worker: "worker.js", mic: "mic.js" };

it.each(Object.entries(SOURCES))("%s의 이름과 크기가 파일과 같다", (key, source) => {
  const body = readFileSync(join(process.cwd(), "voice", source));
  const { name, bytes } = files[key as keyof typeof files];
  expect(bytes).toBe(body.length);
  expect(name).toContain(createHash("sha256").update(body).digest("hex").slice(0, 10));
});
