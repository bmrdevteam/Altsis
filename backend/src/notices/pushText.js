/**
 * 푸시의 제목·본문을 받는 사람의 언어로 만든다(services/webPush.js가 쓴다).
 * 받는 사람 언어는 묶음 조회 한 번(recipientLocale.js)으로 정하고, 한국어·스위치 꺼진 학원은 저장된 글 그대로다.
 * 서버가 늘 본문을 채워 보내므로 화면 쪽(sw.js)의 예비 문구는 쓰이지 않는다.
 */
import { DEFAULT_LOCALE } from "../utils/locale.js";
import { chromeText } from "./chrome.js";
import { recipientLocales } from "./recipientLocale.js";
import { renderNotice } from "./render.js";

const trimmed = (value) => (value && String(value).trim()) || "";

/**
 * 저장된 알림의 푸시 글.
 * @param {string} academyId
 * @param {string[]} userKeys - String(user._id)
 * @returns {Promise<(userKey: string, notification: object) => { title: string, body: string }>}
 */
export const noticePushTexts = async (academyId, userKeys) => {
  const localeByUser = await recipientLocales(academyId, userKeys);
  return (userKey, notification) => {
    const locale = localeByUser.get(String(userKey)) || DEFAULT_LOCALE;
    const notice = renderNotice(notification, locale);
    return {
      title: notice.title || "Altsis",
      body: trimmed(notice.description) || chromeText(locale, "push.tapToOpen"),
    };
  };
};

/**
 * 채팅 푸시 글. 제목은 글자이거나, 고정 문구가 섞일 때 받는 사람 언어를 받아 만드는 함수다.
 * 보낸 사람이 쓴 글만 나가면 언어를 읽지 않는다(조회 없음).
 * @param {string} academyId
 * @param {string[]} userKeys
 * @param {{ title?: string|((locale: "ko"|"en") => string), body?: string }} message
 * @returns {Promise<(userKey: string) => { title: string, body: string }>}
 */
export const chatPushTexts = async (academyId, userKeys, { title, body }) => {
  const chatBody = trimmed(body);
  const needsLocale = typeof title === "function" || !title || !chatBody;
  const localeByUser = needsLocale ? await recipientLocales(academyId, userKeys) : new Map();
  return (userKey) => {
    const locale = localeByUser.get(String(userKey)) || DEFAULT_LOCALE;
    const chatTitle = typeof title === "function" ? title(locale) : title;
    return {
      title: chatTitle || chromeText(locale, "push.chatTitle"),
      body: chatBody || chromeText(locale, "push.chatBody"),
    };
  };
};

/** 테스트 푸시 글(받는 사람 한 명). */
export const testPushText = async (academyId, user) => {
  const key = String(user._id);
  const locale = (await recipientLocales(academyId, [key])).get(key) || DEFAULT_LOCALE;
  return { title: chromeText(locale, "push.testTitle"), body: chromeText(locale, "push.testBody") };
};
