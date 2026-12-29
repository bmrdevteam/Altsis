/**
 * 저장된 알림을 받는 사람의 언어로 그린다(푸시·이메일처럼 서버가 글을 만들어 보내는 곳에서 쓴다).
 * 한국어면 저장된 글 그대로다(사전을 거치지 않는다). 영어면 `i18n` 키로 서버 사전에서 찾고,
 * 키가 없거나 사전에 없으면 저장된 글을 쓴다 — 옛 알림과 사용자가 쓴 글은 그대로 보인다.
 */
import { NOTICE_LOCALES } from "../data/noticeLocales.generated.js";
import { DEFAULT_LOCALE } from "../utils/locale.js";

const FIELDS = ["category", "title", "description"];

/** 사전에서 점으로 이은 키를 찾는다. 문장이 아니면 undefined. */
export const lookupNotice = (locale, key, locales = NOTICE_LOCALES) => {
  let node = locales?.[locale];
  for (const part of String(key || "").split(".")) {
    if (!node || typeof node !== "object" || !Object.prototype.hasOwnProperty.call(node, part)) return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
};

/** `{{이름}}` 자리에 값을 끼운다(i18next와 같은 꼴, 이스케이프 없음). */
export const fillNotice = (template, params = {}) =>
  String(template).replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, name) => {
    const value = params?.[name];
    return value === undefined || value === null ? "" : String(value);
  });

/**
 * @param {{ category?: string, title?: string, description?: string, i18n?: Record<string, { key?: string, params?: object }> }} notification
 * @param {"ko"|"en"} locale
 * @returns {{ category?: string, title?: string, description?: string }}
 */
export const renderNotice = (notification, locale, locales = NOTICE_LOCALES) => {
  const out = {};
  for (const field of FIELDS) {
    const stored = notification?.[field];
    const ref = locale === DEFAULT_LOCALE ? null : notification?.i18n?.[field];
    const template = ref?.key ? lookupNotice(locale, ref.key, locales) : undefined;
    out[field] = template === undefined ? stored : fillNotice(template, ref.params);
  }
  return out;
};
