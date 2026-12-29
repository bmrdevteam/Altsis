/** frontend/build를 내준다. 파일이 아닌 주소는 배포와 같이 index.html로 답해 화면 라우터가 연다. */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../frontend/build/", import.meta.url));
const INDEX = path.join(ROOT, "index.html");
const TYPES = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".json": "application/json",
  ".mjs": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};

if (!fs.existsSync(INDEX)) {
  console.error(
    "frontend/build가 없습니다. e2e/README.md의 빌드 명령을 먼저 돌리세요.",
  );
  process.exit(1);
}

const fileFor = (url) => {
  const file = path.join(
    ROOT,
    decodeURIComponent(new URL(url, "http://localhost").pathname),
  );
  return file.startsWith(ROOT) &&
    fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    ? file
    : INDEX;
};

http
  .createServer((req, res) => {
    const file = fileFor(req.url);
    res.setHeader(
      "Content-Type",
      TYPES[path.extname(file)] ?? "application/octet-stream",
    );
    fs.createReadStream(file).pipe(res);
  })
  .listen(Number(process.env.PORT), "localhost");
