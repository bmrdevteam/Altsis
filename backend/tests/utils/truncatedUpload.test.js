/**
 * 중간에 끊긴 업로드가 서버를 끄지 않는다. multer 1.x는 본문이 잘린 multipart 요청에서 잡을 수 없는 예외를 던졌다.
 * 실제 multer·multer-s3·aws-sdk를 쓰고, S3만 이 파일 안의 작은 HTTP 서버로 대신한다.
 */
import http from "http";
import net from "net";
import express from "express";

jest.mock("../../src/log/logger.js", () => ({ logger: { error: jest.fn() } }));
jest.mock("../../src/services/academyStorage.js", () => ({ tryCommitUpload: jest.fn() }));

const BOUNDARY = "X";
const PART_HEAD = `--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`;
const BODY_END = `\r\n--${BOUNDARY}--\r\n`;
const FILE = "x".repeat(300 * 1024);

const listen = (handler) =>
  new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });

let s3Server;
let appServer;
let settled;
const savedEndpoint = process.env.s3_endpoint2;

beforeAll(async () => {
  s3Server = await listen((req, res) => {
    req.resume();
    req.on("end", () => res.setHeader("ETag", '"etag"').end());
  });
  // fileBucket은 읽힐 때 주소를 정하므로, 주소를 넣은 뒤에 불러온다.
  process.env.s3_endpoint2 = `http://127.0.0.1:${s3Server.address().port}`;
  const { uploadSingle } = await import("../../src/controllers/altAppUploadSteps.js");
  const { fileS3, fileBucket } = await import("../../src/_s3/fileBucket.js");
  const { default: multer } = await import("multer");
  const { default: multerS3 } = await import("multer-s3");
  const autoType = multer({
    storage: multerS3({ s3: fileS3, bucket: fileBucket, contentType: multerS3.AUTO_CONTENT_TYPE }),
  }).single("file");
  const autoTypeStep = (req, res, next) =>
    autoType(req, res, (error) => (error ? res.status(400).send({ message: error.message }) : next()));
  const onSettled = (req, res, next) => {
    res.on("close", () => settled?.());
    next();
  };
  const publicLink = (req, res, next) => {
    Object.assign(req, { publicAcademyId: "acad", publicFormId: "form" });
    next();
  };
  const ok = (req, res) => res.status(200).send({ size: req.file.size });

  const app = express();
  app.use(onSettled);
  app.post("/app", publicLink, uploadSingle, ok);
  app.post("/auto", autoTypeStep, ok);
  appServer = await new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => resolve(server));
  });
});

afterAll(async () => {
  if (savedEndpoint === undefined) delete process.env.s3_endpoint2;
  else process.env.s3_endpoint2 = savedEndpoint;
  for (const server of [appServer, s3Server]) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

/** 요청 본문을 그대로 보내고 응답 상태 코드를 돌려준다. */
const post = (path, body, { missingBytes = 0, hangUp = false } = {}) =>
  new Promise((resolve, reject) => {
    const socket = net.connect(appServer.address().port, "127.0.0.1");
    let reply = "";
    socket.on("error", reject);
    socket.on("data", (chunk) => (reply += chunk));
    socket.on("close", () => resolve(Number(reply.split(" ")[1]) || null));
    socket.write(
      `POST ${path} HTTP/1.1\r\nHost: test\r\nConnection: close\r\n` +
        `Content-Type: multipart/form-data; boundary=${BOUNDARY}\r\n` +
        `Content-Length: ${Buffer.byteLength(body) + missingBytes}\r\n\r\n`
    );
    socket.write(body, () => hangUp && socket.destroy());
  });

describe.each([
  ["웹앱 공개 링크 업로드", "/app"],
  ["형식을 내용으로 알아내는 업로드", "/auto"],
])("%s", (_name, path) => {
  test("온전한 파일은 S3에 저장된다", async () => {
    expect(await post(path, PART_HEAD + FILE + BODY_END)).toBe(200);
  });

  test("끝이 잘린 본문은 400으로 답하고, 서버는 다음 업로드를 받는다", async () => {
    expect(await post(path, PART_HEAD + FILE)).toBe(400);
    expect(await post(path, PART_HEAD + FILE + BODY_END)).toBe(200);
  });

  test("연결이 끊긴 업로드는 요청을 끝내고, 서버는 다음 업로드를 받는다", async () => {
    const closed = new Promise((resolve) => (settled = resolve));
    await post(path, PART_HEAD + FILE, { missingBytes: 1000, hangUp: true });
    await closed;
    settled = undefined;
    expect(await post(path, PART_HEAD + FILE + BODY_END)).toBe(200);
  });
});
