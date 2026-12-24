import common from "./sentences/common.js";
import form from "./sentences/form.js";
import board from "./sentences/board.js";
import course from "./sentences/course.js";
import misc from "./sentences/misc.js";
import more from "./sentences/more.js";

/**
 * 서버가 응답으로 보내는 한국어 문장의 종류 표.
 *
 * 응답의 `message`는 지금까지와 같은 한국어 문장 그대로 둔다
 * (Alter가 그 글을 읽는다: alter/tools/lib/controllerCall.js의 publicMessage. 한국어 화면도 그 글을 그대로 보인다).
 * 그 옆에 종류 `code`(와 값 `params`)를 덧붙여, 영어 화면이 사전 `common:srv.<code>`로 옮길 수 있게 한다
 * (frontend/src/hooks/_message.ts의 messageFromResponse).
 *
 * 종류를 더할 때: 영역 파일(./sentences/<영역>.js)에 `{ code, ko(params) }`를 더하고, 프런트 사전
 * frontend/src/i18n/locales/{ko,en}/common.json의 `srv.<code>`에 같은 글을, tests/messages/sentences.fixed.js에 고정 글자를 더한다
 * (tests/messages/sentences.test.js가 셋이 맞는지 본다). 글자가 조금이라도 다른 문장은 다른 종류다.
 * 값(params)에는 숫자·이름 같은 값만 넣는다. 낱말을 끼워 문장을 만들지 않는다.
 */
export const SENTENCES = Object.freeze({ ...common, ...form, ...board, ...course, ...misc, ...more });
const CODES = new Set(Object.values(SENTENCES).map((entry) => entry.code));

/** 응답 본문. `{ message: 한국어 문장, code, params? }` — controllers/altApps.js, routes/alterChatHandlers.js와 같은 모양. */
export const sentence = (kind, params) => {
  const entry = SENTENCES[kind];
  if (!entry) throw new Error(`unknown sentence kind: ${kind}`);
  const body = { message: entry.ko(params || {}), code: entry.code };
  if (params && Object.keys(params).length > 0) body.params = params;
  return body;
};

/** 문장으로 거절한다: `res.status(status).send({ message, code, params })`. */
export const fail = (res, status, kind, params) => res.status(status).send(sentence(kind, params));

/**
 * 서비스·유틸이 문장을 결과나 오류에 실어 보내는 길.
 *  - 결과: `{ ok: false, status: 400, ...sentence("kind") }` — message는 그대로고 code(·params)가 붙는다.
 *  - 오류: `throw sentenceError("kind", params, { status: 400 })`.
 *  - 컨트롤러: `res.status(x).send(bodyOf(resultOrError))` — 표에 있는 code만 싣는다(Node·Mongo의 err.code는 싣지 않는다).
 */
export const bodyOf = (source) => {
  const body = { message: source.message };
  if (!CODES.has(source.code)) return body;
  body.code = source.code;
  if (source.params) body.params = source.params;
  return body;
};

/**
 * 묶음 코드(Alter 계열의 INVALID_INPUT·NOT_FOUND처럼 여러 문장이 함께 쓰는 code)를 싣는 응답에 문장 종류를 곁들인다.
 * `{ code: 묶음 코드, sentence: 종류 code, message, params? }` — 프런트는 sentence를 먼저 사전(common:srv)에서 찾는다.
 */
export const withFamilyCode = (familyCode, kind, params) => {
  const { code, ...rest } = sentence(kind, params);
  return { code: familyCode, sentence: code, ...rest };
};

/** 서비스가 오류에 실은 문장 종류(err.sentence)를 응답에 옮긴다. 표에 있는 code만 싣는다. */
export const sentenceOf = (err) => (CODES.has(err?.sentence) ? { sentence: err.sentence } : {});

export const sentenceError = (kind, params, extra) => {
  const { message, ...rest } = sentence(kind, params);
  return Object.assign(new Error(message), rest, extra);
};
