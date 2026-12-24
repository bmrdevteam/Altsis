/**
 * 푸시·메일의 고정 문구(알림 종류가 아닌 틀의 글)를 받는 사람의 언어로 찾는다.
 * 문구는 사전 영역 "notice"의 `chrome` 묶음에 있다(원본 frontend/src/i18n/locales/<언어>/notice.json, 서버 사본은 생성 파일).
 * 한국어 사전의 글이 옮기기 전 코드의 글과 같은 글자다 — tests/notices/chrome.test.js가 고정한다.
 */
import { NOTICE_LOCALES } from "../data/noticeLocales.generated.js";
import { DEFAULT_LOCALE } from "../utils/locale.js";
import { fillNotice, lookupNotice } from "./render.js";

/** 키마다 끼우는 값 이름. 사전의 ko·en 키와 같아야 한다(시험이 본다). */
export const CHROME_KEYS = Object.freeze({
  "push.tapToOpen": [],
  "push.chatTitle": [],
  "push.chatBody": [],
  "push.groupChat": [],
  "push.boardChat": [],
  "push.board": [],
  "push.teamRoom": [],
  "push.mention": ["sender", "room"],
  "push.threadReply": ["sender", "room"],
  "push.testTitle": [],
  "push.testBody": [],
  "mail.school": [],
  "mail.board": [],
  "mail.form": [],
  "mail.notice": [],
  "mail.open": [],
  "mail.footer": [],
  "mail.testTitle": [],
  "mail.testBody": [],
  "mail.testCategory": [],
  "mail.platformTestTitle": [],
  "mail.platformTestBody": [],
  "reset.subject": ["academyName"],
  "reset.intro": ["userName"],
  "reset.link": [],
  "reset.note": [],
});

/**
 * @param {"ko"|"en"} locale
 * @param {keyof typeof CHROME_KEYS} key - `chrome.` 뒤의 경로
 * @param {Record<string, string|number>} [params]
 * @returns {string} 그 언어에 없으면 한국어 글
 */
export const chromeText = (locale, key, params, locales = NOTICE_LOCALES) => {
  const template =
    lookupNotice(locale, `chrome.${key}`, locales) ?? lookupNotice(DEFAULT_LOCALE, `chrome.${key}`, locales);
  if (template === undefined) throw new Error(`chrome text missing: ${key}`);
  return params ? fillNotice(template, params) : template;
};
