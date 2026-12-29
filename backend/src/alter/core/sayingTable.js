/**
 * 화면 글 문장 표의 꼴과 풀이. No domain imports.
 *
 * 문장 하나는 표의 한 줄이다: `"열쇠": { ko: "한국어 틀", en: "영어 틀" }`. 수(`{{n}}`)에 따라 영어가 갈리면
 * `enOne`(n이 1일 때의 글)을 더한다 — en은 그 밖의 수에 쓰는 글이다.
 * 한 줄에 적되, ko와 en에 모두 「/」가 있으면 en을 다음 줄로 내린다(한국어 정규식 래칫이 한 줄의 `/…/`를 정규식으로 센다).
 * - 서버는 ko만 쓴다(core/sayings.js의 SAYINGS). Alter·저장·한국어 화면이 읽는 글은 ko 틀로 만든 글 그대로다.
 * - 화면 사전(frontend/src/i18n/locales/<ko|en>/alter.json의 say·read·think)은 이 표에서 만든다:
 *   `npm run sync-sayings`(backend/scripts/syncSayings.js). 사전의 그 세 갈래는 손으로 고치지 않는다.
 *   표와 사전이 어긋나면 tools/__tests__/sayingDictionary.test.js가 떨어진다.
 */

/** 표 → 서버가 쓰는 한국어 틀(열쇠 → 글). */
export const koOf = (table) => Object.fromEntries(Object.entries(table).map(([key, one]) => [key, one.ko]));

/** 화면 사전에서 문장 표가 맡는 갈래(alter 영역의 최상위 키). 이 갈래의 키는 모두 표에서 나온다. */
export const SAYING_ROOTS = ["say", "read", "think"];

/**
 * 표 → 화면 사전에 실을 글(언어 → 열쇠 → 글). enOne이 있는 줄은 화면이 수로 고르는 짝(…One·…Many)을 함께 낸다
 * (frontend alterUi/say.ts — 한국어는 세 키가 같은 글자다). 꼴이 어긋난 줄·겹치는 열쇠는 던진다.
 */
export const sayingDictionary = (table) => {
  const out = { ko: {}, en: {} };
  const put = (key, ko, en) => {
    if (key in out.ko) throw new Error(`화면 글 열쇠가 겹칩니다: ${key}`);
    out.ko[key] = ko;
    out.en[key] = en;
  };
  for (const [key, one] of Object.entries(table)) {
    if (!SAYING_ROOTS.includes(key.split(".")[0])) throw new Error(`문장 표가 맡지 않는 갈래의 열쇠입니다: ${key}`);
    if (typeof one?.ko !== "string" || typeof one?.en !== "string") throw new Error(`ko·en 글이 모두 있어야 합니다: ${key}`);
    put(key, one.ko, one.en);
    if (one.enOne === undefined) continue;
    if (typeof one.enOne !== "string") throw new Error(`enOne은 글이어야 합니다: ${key}`);
    put(`${key}One`, one.ko, one.enOne);
    put(`${key}Many`, one.ko, one.en);
  }
  return out;
};
