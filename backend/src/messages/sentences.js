/**
 * 서버가 응답으로 보내는 한국어 문장의 종류 표.
 *
 * 응답의 `message`는 지금까지와 같은 한국어 문장 그대로 둔다
 * (Alter가 그 글을 읽는다: alter/tools/lib/controllerCall.js의 publicMessage. 한국어 화면도 그 글을 그대로 보인다).
 * 그 옆에 종류 `code`(와 값 `params`)를 덧붙여, 영어 화면이 사전 `common:srv.<code>`로 옮길 수 있게 한다
 * (frontend/src/hooks/_message.ts의 messageFromResponse).
 *
 * 종류를 더할 때: 여기에 `{ code, ko(params) }`를 더하고, 프런트 사전
 * frontend/src/i18n/locales/{ko,en}/common.json의 `srv.<code>`에 같은 글을 더한다
 * (tests/messages/sentences.test.js가 둘이 맞는지 본다).
 * 값(params)에는 숫자·이름 같은 값만 넣는다. 낱말을 끼워 문장을 만들지 않는다.
 */
export const SENTENCES = Object.freeze({
  serverError: { code: "SERVER_ERROR", ko: () => "서버 오류가 발생했습니다." },
  fileTooLarge: { code: "FILE_TOO_LARGE", ko: ({ mb }) => `파일 크기는 ${mb}MB를 초과할 수 없습니다.` },
  aiRefFileTypeUnsupported: {
    code: "AI_REF_FILE_TYPE_UNSUPPORTED",
    ko: () => "지원하지 않는 파일 형식입니다. PDF, DOCX, TXT, HWP 파일만 업로드할 수 있습니다.",
  },
});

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
