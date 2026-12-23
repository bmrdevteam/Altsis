/**
 * 화면 문구 사전. 문구는 locales/<언어>/<영역>.json에 두고 화면은 키로 찾는다.
 * 영어 사전에 없는 키는 한국어 문구로 보인다(fallbackLng) — 번역이 덜 돼도 화면이 깨지지 않는다.
 * 두 사전의 키가 같은지는 .github/scripts/check-i18n.mjs가 검사한다.
 */
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "./locale";

import koBoards from "./locales/ko/boards.json";
import koCommon from "./locales/ko/common.json";
import koForms from "./locales/ko/forms.json";
import koOwner from "./locales/ko/owner.json";
import koSettings from "./locales/ko/settings.json";
import enBoards from "./locales/en/boards.json";
import enCommon from "./locales/en/common.json";
import enForms from "./locales/en/forms.json";
import enOwner from "./locales/en/owner.json";
import enSettings from "./locales/en/settings.json";

export const NAMESPACES = ["boards", "common", "forms", "owner", "settings"] as const;

export const resources = {
  ko: { boards: koBoards, common: koCommon, forms: koForms, owner: koOwner, settings: koSettings },
  en: { boards: enBoards, common: enCommon, forms: enForms, owner: enOwner, settings: enSettings },
} as const;

i18n.use(initReactI18next).init({
  resources,
  lng: DEFAULT_LOCALE,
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
