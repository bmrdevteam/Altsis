/**
 * 계정 수정 결함(2026-12-21)을 실제 express·mongoose로 재현한다: try/catch 없는 async 핸들러에서
 * 배열 값 때문에 검사가 실패해도, 거부가 오류 처리기로 가서 JSON 400으로 끝나고 프로세스 수준
 * unhandledRejection이 생기지 않아야 한다.
 */
import http from "http";
import express from "express";
import mongoose from "mongoose";
import "../../src/utils/asyncRouteErrors.js";
import { apiErrorJson } from "../../src/middleware/apiFallback.js";

jest.mock("../../src/log/logger.js", () => ({ logger: { error: jest.fn(), info: jest.fn() } }));

const Person = mongoose.model(
  "AsyncRouteErrorsPerson",
  new mongoose.Schema({ email: { type: String } })
);

const buildApp = () => {
  const app = express();
  app.use(express.json());
  const router = express.Router();
  // users.updateEmail과 같은 모양: try/catch 없이 값을 넣고 저장 전 검사를 기다린다.
  router.put("/email", async (req, res) => {
    const doc = new Person();
    doc.email = req.body.email;
    await doc.validate();
    res.status(200).send({ email: doc.email });
  });
  router.get("/boom", async () => {
    throw new Error("internal detail");
  });
  router.get("/reject-undefined", () => Promise.reject(undefined));
  router.get("/sync", () => {
    throw new Error("sync");
  });
  app.use("/api/users", router);
  app.use("/api", apiErrorJson);
  return app;
};

let server;
let base;
const rejections = [];
const onRejection = (reason) => rejections.push(reason);

beforeAll(async () => {
  process.on("unhandledRejection", onRejection);
  server = buildApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}/api/users`;
});

afterAll(async () => {
  process.off("unhandledRejection", onRejection);
  await new Promise((resolve) => server.close(resolve));
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** jest 환경에 fetch가 없을 수 있어 http로 부른다. */
const request = (path, { method = "GET", body } = {}) =>
  new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : JSON.stringify(body);
    const req = http.request(
      `${base}${path}`,
      { method, headers: data ? { "content-type": "application/json" } : {} },
      (res) => {
        let text = "";
        res.on("data", (chunk) => (text += chunk));
        res.on("end", () => resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null }));
      }
    );
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });

describe("async 라우트 오류 전달", () => {
  test("정상 값은 그대로 처리된다", async () => {
    const res = await request("/email", { method: "PUT", body: { email: "a@b.co" } });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email: "a@b.co" });
  });

  test("배열 값으로 검사가 실패하면 400 JSON이고 서버는 계속 응답한다", async () => {
    const res = await request("/email", { method: "PUT", body: { email: ["a@b.co", "c@d.co"] } });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_INPUT");
    await settle();
    expect(rejections).toEqual([]);

    const again = await request("/email", { method: "PUT", body: { email: "x@y.co" } });
    expect(again.status).toBe(200);
  });

  test("그 밖의 예외는 내부 메시지 없이 500 JSON", async () => {
    const res = await request("/boom");
    expect(res.status).toBe(500);
    const { body } = res;
    expect(body.code).toBe("SERVER_ERROR");
    expect(JSON.stringify(body)).not.toContain("internal detail");
    await settle();
    expect(rejections).toEqual([]);
  });

  test("이유 없는 거부도 정상 진행으로 읽지 않고 500", async () => {
    const res = await request("/reject-undefined");
    expect(res.status).toBe(500);
  });

  test("동기 예외는 예전처럼 오류 처리기로 간다", async () => {
    const res = await request("/sync");
    expect(res.status).toBe(500);
  });
});
