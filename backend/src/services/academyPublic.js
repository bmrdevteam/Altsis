/**
 * 로그인하지 않은 사람이 보는 학원 정보. 입장 화면(Login, ChooseAcademy)은 아이디와 이름,
 * 그리고 그 화면을 어떤 언어로 보일지 정하는 두 칸(i18nEnabled, defaultLocale)만 쓴다.
 * 예전에는 문서 전체(관리자 아이디·연락처·요금제)를 돌려줬고, 형식 검사가 없어
 * `?academyId[$regex]=`로 학원을 하나씩 찾아낼 수 있었다(2026-12-21 점검).
 */
import { Academy } from "../models/index.js";
import { validate } from "../utils/validate.js";
import { DEFAULT_LOCALE, isSupportedLocale } from "../utils/locale.js";

/** 공개해도 되는 칸. */
export const PUBLIC_ACADEMY_FIELDS = ["academyId", "academyName", "i18nEnabled", "defaultLocale"];

/**
 * @param {unknown} academyId 요청에서 온 값. 형식이 틀리면 찾지 않는다.
 * @param {{ findOne: Function }} [model] 시험용
 * @returns {Promise<{ academyId: string, academyName: string, i18nEnabled: boolean, defaultLocale: "ko"|"en" } | null>}
 */
export async function findPublicAcademy(academyId, model = Academy) {
  if (!validate("academyId", academyId)) return null;
  const academy = await model.findOne({ academyId }, PUBLIC_ACADEMY_FIELDS.join(" ")).lean();
  if (!academy) return null;
  return {
    academyId: academy.academyId,
    academyName: academy.academyName,
    i18nEnabled: academy.i18nEnabled === true,
    defaultLocale: isSupportedLocale(academy.defaultLocale) ? academy.defaultLocale : DEFAULT_LOCALE,
  };
}
