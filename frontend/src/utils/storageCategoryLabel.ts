/**
 * 저장 용량 분류의 화면 이름.
 *
 * 서버(backend/src/services/academyStorage.js)는 분류마다 키(`key`)와 한국어 이름(`name`)을 준다. 이름은 Alter의
 * 학교 대시보드 도구도 읽는 값이라 바꾸지 않고, 화면에 그릴 때만 키로 사전(`owner:plans.cat.<key>`)을 찾는다.
 * 한국어 화면은 서버가 준 이름 그대로다. 키가 없거나(옛 서버) 사전에 없으면 받은 이름이 보인다.
 */
import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";

export const storageCategoryLabel = (key: string | undefined, name: string): string => {
  if (!key || i18n.language === DEFAULT_LOCALE) return name;
  const dictKey = `owner:plans.cat.${key}`;
  return i18n.exists(dictKey) ? i18n.t(dictKey as "owner:plans.cat.chat") : name;
};
