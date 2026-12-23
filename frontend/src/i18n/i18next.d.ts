import "i18next";
import type { resources } from "./index";

/**
 * 사전 키를 타입으로 검사한다: 없는 키를 쓰면 컴파일에서 걸린다.
 * 한국어 사전이 기준이다(영어 사전과 키가 같은지는 .github/scripts/check-i18n.mjs가 본다).
 */
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: (typeof resources)["ko"];
    returnNull: false;
  }
}
