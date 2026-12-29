import i18n from "i18n";

/** 다른 언어판이 있는 언어(altsis-site/<언어>). 없는 언어는 한국어판을 본다 */
const SITE_LOCALES = ["en"];

/** 첫 페이지·도입·시연 화면의 자료(altsis-site/build.js가 public/altsis에 만든다). 지금 화면 언어의 것 */
export const altsisFile = (name: string) => `${process.env.PUBLIC_URL || ""}/altsis/${SITE_LOCALES.includes(i18n.language) ? `${i18n.language}/` : ""}${name}`;
