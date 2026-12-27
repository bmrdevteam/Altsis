/** 고른 워드·한글 파일을 문서로 시작할 내용으로 읽는다(routes/documentReadHandler.js). 저장하지 않으므로 DB도 S3도 쓰지 않는다. */
import http from "http";
import express from "express";
import { readDocumentFile } from "../../src/routes/documentReadHandler.js";
import { exportMarkdown } from "../../src/services/markdownExport/index.js";
import { buildZip } from "../../src/services/markdownExport/zip.js";

jest.mock("../../src/log/logger.js", () => ({ logger: { error: jest.fn() } }));

let server;
beforeAll(async () => {
  const app = express();
  app.post("/read", readDocumentFile);
  server = await new Promise((resolve) => {
    const made = http.createServer(app).listen(0, "127.0.0.1", () => resolve(made));
  });
});
afterAll(() => new Promise((resolve) => server.close(resolve)));

const send = async (bytes, name) => {
  const data = new FormData();
  if (bytes) data.append("file", new Blob([bytes]), name);
  const answer = await fetch(`http://127.0.0.1:${server.address().port}/read`, { method: "POST", body: data });
  return { status: answer.status, body: await answer.json() };
};
const hwpx = (text) => buildZip([{ name: "Contents/section0.xml", data: Buffer.from(`<hs:sec><hp:p><hp:run><hp:t>${text}</hp:t></hp:run></hp:p></hs:sec>`) }]);

test("워드는 제목·목록·표를 살린 HTML로 준다", async () => {
  const { buffer } = exportMarkdown({ content: "# 바다 여행\n\n- 도시락\n\n| 이름 | 반 |\n| --- | --- |\n| 가온 | 1 |\n", format: "docx" });
  const { status, body } = await send(buffer, "안내.DOCX");
  expect(status).toBe(200);
  expect(body.html).toMatch(/<h1>.*바다 여행.*<\/h1>/);
  expect(body.html).toMatch(/<li>.*도시락/);
  expect(body.html).toMatch(/<td>.*가온/);
});

test("한글은 글자만 준다", async () => {
  expect(await send(hwpx("상담 안내"), "상담.hwpx")).toEqual({ status: 200, body: { text: "상담 안내" } });
});

test("깨졌거나 비었거나 받지 않는 파일은 까닭을 알린다", async () => {
  const unreadable = { status: 400, body: { code: "DOCUMENT_UNREADABLE", message: "읽을 수 없는 파일입니다." } };
  expect(await send(Buffer.from("워드 아님"), "가짜.docx")).toEqual(unreadable);
  expect(await send(hwpx(" "), "빈 것.hwpx")).toEqual(unreadable);
  expect(await send(Buffer.from("x"), "그림.png")).toEqual(unreadable);
  expect(await send(null)).toEqual(unreadable);
});

test("20MB를 넘으면 받지 않는다", async () => {
  const { status, body } = await send(Buffer.alloc(20 * 1024 * 1024 + 1), "큰 것.docx");
  expect([status, body.code, body.params]).toEqual([400, "FILE_TOO_LARGE", { mb: 20 }]);
});
