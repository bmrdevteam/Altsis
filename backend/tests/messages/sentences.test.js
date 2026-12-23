/**
 * 서버 문장 종류 표(src/messages/sentences.js).
 *  - 응답의 message는 한국어 문장 그대로다(Alter와 한국어 화면이 읽는다). 글자를 고정한다.
 *  - 종류마다 프런트 사전 common:srv.<code>가 ko·en에 있어야 영어 화면이 옮길 수 있다.
 *  - ko 사전의 글에 값을 끼우면 서버 문장과 같은 글자여야 한다(둘이 갈라지지 않게).
 */
import fs from "fs";
import path from "path";
import { SENTENCES, sentence, fail, bodyOf, sentenceError } from "../../src/messages/sentences.js";
import { FIXED } from "./sentences.fixed.js";
import { wrapWithErrorHandler } from "../../src/utils/errorHandler.js";

const dictionary = (locale) =>
  JSON.parse(fs.readFileSync(path.join(__dirname, `../../../frontend/src/i18n/locales/${locale}/common.json`), "utf8"));
const fill = (text, params = {}) => text.replace(/\{\{(\w+)\}\}/g, (_, name) => String(params[name]));
const placeholders = (text) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

const fakeRes = () => {
  const out = {};
  const res = { status: (code) => ((out.status = code), res), send: (body) => ((out.body = body), res) };
  return { res, out };
};

describe("서버 문장 종류 표", () => {
  const ko = dictionary("ko").srv;
  const en = dictionary("en").srv;

  test("모든 종류가 고정 표에 있다(빠뜨리지 않게)", () => {
    expect(Object.keys(FIXED).sort()).toEqual(Object.keys(SENTENCES).sort());
  });

  test("code는 겹치지 않고 코드 모양이다", () => {
    const codes = Object.values(SENTENCES).map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[A-Z0-9_]+$/);
  });

  describe.each(Object.keys(SENTENCES))("%s", (kind) => {
    const { code } = SENTENCES[kind];
    const { params, ko: fixed } = FIXED[kind] || {};

    test("한국어 글자가 그대로다", () => {
      expect(sentence(kind, params).message).toBe(fixed);
    });

    test("본문은 { message, code, params? }", () => {
      expect(sentence(kind, params)).toEqual(params ? { message: fixed, code, params } : { message: fixed, code });
    });

    test("프런트 사전 srv.<code>가 en·ko에 있고 값 이름이 같다", () => {
      expect(typeof en[code]).toBe("string");
      expect(typeof ko[code]).toBe("string");
      expect(en[code]).not.toMatch(/[가-힣]/);
      expect(placeholders(en[code])).toEqual(placeholders(ko[code]));
      expect(placeholders(ko[code])).toEqual(Object.keys(params || {}).sort());
    });

    test("ko 사전에 값을 끼우면 서버 문장과 같은 글자다", () => {
      expect(fill(ko[code], params)).toBe(fixed);
    });
  });

  test("프런트 사전 srv에 서버 표에 없는 code가 없다", () => {
    const codes = Object.values(SENTENCES).map((s) => s.code).sort();
    expect(Object.keys(en).sort()).toEqual(codes);
    expect(Object.keys(ko).sort()).toEqual(codes);
  });

  test("fail은 상태와 본문을 보낸다", () => {
    const { res, out } = fakeRes();
    fail(res, 400, "fileTooLarge", { mb: 10 });
    expect(out).toEqual({
      status: 400,
      body: { message: "파일 크기는 10MB를 초과할 수 없습니다.", code: "FILE_TOO_LARGE", params: { mb: 10 } },
    });
  });

  test("모르는 종류는 던진다", () => {
    expect(() => sentence("nope")).toThrow();
  });

  test("bodyOf는 표에 있는 code만 싣는다", () => {
    expect(bodyOf({ ok: false, status: 400, ...sentence("fileTooLarge", { mb: 10 }) })).toEqual(sentence("fileTooLarge", { mb: 10 }));
    expect(bodyOf(Object.assign(new Error("x"), { code: "ENOENT" }))).toEqual({ message: "x" });
    expect(bodyOf({ message: "FORBIDDEN" })).toEqual({ message: "FORBIDDEN" });
  });

  test("sentenceError는 문장·code·덧붙인 값을 싣는다", () => {
    const err = sentenceError("fileTooLarge", { mb: 10 }, { status: 400 });
    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(400);
    expect(bodyOf(err)).toEqual(sentence("fileTooLarge", { mb: 10 }));
  });

  test("errorHandler의 500: message는 그대로, code가 붙는다", async () => {
    const { res, out } = fakeRes();
    const wrapped = wrapWithErrorHandler({
      boom: async () => {
        throw new Error("x");
      },
    });
    await wrapped.boom({}, res);
    expect(out).toEqual({ status: 500, body: { message: "서버 오류가 발생했습니다.", code: "SERVER_ERROR" } });
  });
});
