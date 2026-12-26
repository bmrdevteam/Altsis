/** API 응답 압축: JSON만 줄이고, 흘려보내는 답은 그대로 둔다. */
import express from "express";
import http from "node:http";
import zlib from "node:zlib";
import { compressJson } from "../../src/middleware/compressJson.js";

const rows = Array.from({ length: 500 }, (_, i) => ({ _id: String(i), data: { topic: "마을 하천 수질 지도" } }));
let server;
let sentBytes;

const get = (path, headers = { "accept-encoding": "gzip" }) =>
  new Promise((resolve, reject) => {
    http
      .get({ port: server.address().port, path, headers }, (res) => {
        const chunks = [];
        const arrivals = [];
        res.on("data", (chunk) => {
          chunks.push(chunk);
          arrivals.push(Date.now());
        });
        res.on("end", () => resolve({ headers: res.headers, body: Buffer.concat(chunks), arrivals }));
      })
      .on("error", reject);
  });

beforeAll(async () => {
  const app = express();
  app.use(compressJson);
  app.use((req, res, next) => {
    res.on("finish", () => (sentBytes = res.get("content-length") || res.locals.bodyBytes));
    next();
  });
  app.get("/rows", (req, res) => res.send({ rows }));
  app.get("/small", (req, res) => res.send({ ok: true }));
  app.get("/file", (req, res) => res.type("text/csv").send("가".repeat(5000)));
  app.get("/stream", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.write("data: 1\n\n");
    setTimeout(() => res.end("data: 2\n\n"), 80);
  });
  await new Promise((resolve) => (server = app.listen(0, resolve)));
});
afterAll(() => new Promise((resolve) => server.close(resolve)));

test("큰 JSON은 줄여 보내고, 풀면 같은 내용이다", async () => {
  const { headers, body } = await get("/rows");
  const plain = JSON.stringify({ rows });
  expect(headers["content-encoding"]).toBe("gzip");
  expect(headers.vary).toMatch(/Accept-Encoding/);
  expect(body.length).toBeLessThan(Buffer.byteLength(plain) / 5);
  expect(zlib.gunzipSync(body).toString()).toBe(plain);
  expect(Number(sentBytes)).toBe(Buffer.byteLength(plain)); // 사용량 통계가 0이 되지 않는다
});

test("압축을 못 받는 쪽, 작은 답, 파일은 그대로 보낸다", async () => {
  expect((await get("/rows", {})).headers["content-encoding"]).toBeUndefined();
  expect((await get("/small")).headers["content-encoding"]).toBeUndefined();
  expect((await get("/file")).headers["content-encoding"]).toBeUndefined();
});

test("흘려보내는 답은 모으지 않고 바로 보낸다", async () => {
  const { headers, arrivals } = await get("/stream");
  expect(headers["content-encoding"]).toBeUndefined();
  expect(arrivals.length).toBe(2);
});
