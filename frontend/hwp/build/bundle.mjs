/** 묶음(../studio.br)과 그 버전(src/components/hwp/version.json)을 적는다 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import packing from "../pack.js";

export const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = path.join(OUT, "../src/components/hwp/version.json");
const STUDIO = path.join(OUT, "studio.br");
export const FONTS = readdirSync(path.join(OUT, "fonts")).sort();

export const brotli = (bytes) =>
  zlib.brotliCompressSync(bytes, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: Number(process.env.QUALITY ?? 11), [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: bytes.length },
  });

export const readVersion = () => {
  try {
    return JSON.parse(readFileSync(VERSION, "utf8"));
  } catch {
    return {};
  }
};
export const readBundle = () => packing.unpack(zlib.brotliDecompressSync(readFileSync(STUDIO)));

/** @param {{ engine: string, ieum: string, rhwp: string, engineSha256: string }} from 무엇으로 지었는지 */
export const writeBundle = (files, { engine, ...from }) => {
  const packed = packing.pack(files);
  writeFileSync(STUDIO, brotli(packed));
  // 배포한 파일은 오래 저장되므로, 내용이 바뀌면 주소도 바뀌어야 한다
  const contents = createHash("sha256").update(packed);
  // 글꼴은 이미 줄어 있어 묶음에 넣지 않고 따로 둔다
  for (const name of FONTS) contents.update(name).update(readFileSync(path.join(OUT, "fonts", name)));
  const version = `${engine}-${contents.digest("hex").slice(0, 8)}`;
  writeFileSync(VERSION, `${JSON.stringify({ version, ...from }, null, 2)}\n`);
  console.log(`hwp: ${version}, ${files.size} files, ${Math.round(packed.length / 1024)}KB`);
};
