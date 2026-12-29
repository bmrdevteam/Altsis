/**
 * 화면 문구 사전. 문구는 locales/<언어>/<영역>.json에 두고 화면은 키로 찾는다.
 * 영어 사전에 없는 키는 한국어 문구로 보인다(fallbackLng) — 번역이 덜 돼도 화면이 깨지지 않는다.
 * 두 사전의 키가 같은지는 .github/scripts/check-i18n.mjs가 검사한다.
 */
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "./locale";
import { readLastLocale } from "./lastLocale";

import koAdmin from "./locales/ko/admin.json";
import koAlter from "./locales/ko/alter.json";
import koBoards from "./locales/ko/boards.json";
import koCommon from "./locales/ko/common.json";
import koCourses from "./locales/ko/courses.json";
import koEditor from "./locales/ko/editor.json";
import koForms from "./locales/ko/forms.json";
import koNotice from "./locales/ko/notice.json";
import koOwner from "./locales/ko/owner.json";
import koPages from "./locales/ko/pages.json";
import koSettings from "./locales/ko/settings.json";
import enAdmin from "./locales/en/admin.json";
import enAlter from "./locales/en/alter.json";
import enBoards from "./locales/en/boards.json";
import enCommon from "./locales/en/common.json";
import enCourses from "./locales/en/courses.json";
import enEditor from "./locales/en/editor.json";
import enForms from "./locales/en/forms.json";
import enNotice from "./locales/en/notice.json";
import enOwner from "./locales/en/owner.json";
import enPages from "./locales/en/pages.json";
import enSettings from "./locales/en/settings.json";

export const NAMESPACES = ["admin", "alter", "boards", "common", "courses", "editor", "forms", "notice", "owner", "pages", "settings"] as const;

export const resources = {
  ko: { admin: koAdmin, alter: koAlter, boards: koBoards, common: koCommon, courses: koCourses, editor: koEditor, forms: koForms, notice: koNotice, owner: koOwner, pages: koPages, settings: koSettings },
  en: { admin: enAdmin, alter: enAlter, boards: enBoards, common: enCommon, courses: enCourses, editor: enEditor, forms: enForms, notice: enNotice, owner: enOwner, pages: enPages, settings: enSettings },
} as const;

i18n.use(initReactI18next).init({
  resources,
  // 사용자를 읽을 때까지 보이는 언어. 읽고 나면 I18nSync가 맞춘다.
  lng: readLastLocale(),
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: [...SUPPORTED_LOCALES],
  ns: [...NAMESPACES],
  defaultNS: "common",
  // React가 값을 이스케이프하므로 한 번 더 하지 않는다.
  interpolation: { escapeValue: false },
  returnNull: false,
  react: { useSuspense: false },
});

export default i18n;
