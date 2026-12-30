import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDockerfile, checkDoc, checkSupport, checkWorkflow, majorOf } from "./nodeVersion.mjs";

test(".nvmrc 읽기", () => {
  assert.equal(majorOf("24\n"), 24);
  assert.equal(majorOf("v24.1.0"), 24);
  assert.equal(majorOf("lts/*"), null);
  assert.equal(majorOf(""), null);
});

test("Dockerfile: 다른 버전과 버전 없는 이미지를 잡는다", () => {
  const look = (text) => checkDockerfile({ file: "Dockerfile", text, major: 24 }).length;
  assert.equal(look("FROM node:24-alpine\n"), 0);
  assert.equal(look("FROM mirror.gcr.io/library/node:24-alpine as build\n"), 0);
  assert.equal(look("FROM node:20-alpine\n"), 1);
  assert.equal(look("FROM node:alpine\n"), 1);
  assert.equal(look("FROM node\n"), 1);
  assert.equal(look("FROM node:240-alpine\n"), 1);
  assert.equal(look("FROM nginx:1\n"), 0);
});

test("워크플로: 숫자를 적거나 .nvmrc를 읽지 않으면 잡는다", () => {
  const look = (text) => checkWorkflow({ file: "a.yml", text }).length;
  const setup = "      - uses: actions/setup-node@v4\n        with:\n";
  assert.equal(look(`${setup}          node-version-file: .nvmrc\n      - run: yarn\n`), 0);
  assert.equal(look(`${setup}          node-version: 20\n`), 1);
  assert.equal(look("      - uses: actions/setup-node@v4\n      - run: yarn\n"), 1);
});

test("워크플로: Node.js를 정하지 않고 Yarn으로 빌드하면 잡는다", () => {
  const look = (text) => checkWorkflow({ file: "a.yml", text }).length;
  assert.equal(look("        run: |\n          cd frontend\n          yarn\n          yarn build\n"), 1);
  assert.equal(look("        run: docker pull image\n"), 0);
});

test("문서: 적힌 버전이 다른 줄을 알린다", () => {
  const look = (text) => checkDoc({ file: "a.md", text, major: 24 });
  assert.deepEqual(look("Node.js 24 LTS\n| **Node.js** | 24.x LTS | `nvm install 24` |\nFROM node:24-alpine"), []);
  assert.equal(look("- Node.js 20 LTS").length, 1);
  assert.equal(look("| **Node.js** | 20.x LTS |").length, 1);
  assert.match(look("글\nFROM node:20-alpine")[0], /a\.md:2:/);
  assert.deepEqual(look("Node.js 의존성 보안 취약점 스캔, Node.js (LTS)"), []);
});

test("지원 기간: 넉넉하면 통과, 다가오면 알림, 지나면 실패", () => {
  assert.equal(checkSupport({ major: 24, today: "2026-12-31" }).level, "ok");
  assert.equal(checkSupport({ major: 24, today: "2027-11-01" }).level, "ok");
  assert.equal(checkSupport({ major: 24, today: "2027-11-02" }).level, "warn");
  assert.equal(checkSupport({ major: 24, today: "2028-04-30" }).level, "warn");
  assert.equal(checkSupport({ major: 24, today: "2028-05-01" }).level, "fail");
  assert.equal(checkSupport({ major: 20, today: "2026-12-31" }).level, "fail");
  assert.equal(checkSupport({ major: 28, today: "2026-12-31" }).level, "fail");
});
