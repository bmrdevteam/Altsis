/**
 * 「이 사람의 화면 언어」를 서버에서 정한다(기본 이름을 붙일 때 쓴다 — utils/defaultNames.js).
 * 규칙은 utils/locale.js의 resolveLocale 하나다: 학원 스위치가 꺼져 있으면 늘 한국어.
 * 찾다가 실패해도 이름 하나 때문에 저장을 막지 않도록 한국어로 돌아간다.
 */
import { Academy, User } from "../models/index.js";
import { DEFAULT_LOCALE, resolveLocale } from "../utils/locale.js";
import { defaultName } from "../utils/defaultNames.js";

const findAcademy = (academyId) =>
  Academy.findOne({ academyId }).select("i18nEnabled defaultLocale").lean();

/**
 * 요청한 사람(req.user, Alter의 ctx.user)의 언어.
 * @param {{ academyId?: string, locale?: string } | null | undefined} user
 * @param {{ findAcademy?: (academyId: string) => Promise<object|null> }} [deps] 시험용
 * @returns {Promise<"ko"|"en">}
 */
export const localeOfUser = async (user, deps = {}) => {
  if (!user?.academyId) return DEFAULT_LOCALE;
  try {
    const academy = await (deps.findAcademy || findAcademy)(user.academyId);
    return resolveLocale({ user, academy });
  } catch {
    return DEFAULT_LOCALE;
  }
};

/**
 * 여러 사람의 언어를 학원 한 번 + 사용자 묶음 한 번으로 찾는다. 스위치가 꺼진 학원은 사용자를 찾지 않는다.
 * @param {string} academyId
 * @param {unknown[]} userIds
 * @param {{ findAcademy?: Function, findUsers?: (ids: unknown[]) => Promise<{ _id: unknown, locale?: string }[]> }} [deps] 시험용
 * @returns {Promise<(userId: unknown) => "ko"|"en">}
 */
export const localesOfUsers = async (academyId, userIds, deps = {}) => {
  try {
    const academy = await (deps.findAcademy || findAcademy)(academyId);
    if (academy?.i18nEnabled !== true) return () => DEFAULT_LOCALE;
    const findUsers =
      deps.findUsers || ((ids) => User(academyId).find({ _id: { $in: ids } }).select("locale").lean());
    const rows = await findUsers(userIds);
    const byId = new Map(rows.map((row) => [String(row._id), row]));
    return (userId) => resolveLocale({ user: byId.get(String(userId)), academy });
  } catch {
    return () => DEFAULT_LOCALE;
  }
};

/**
 * 이 사람의 화면 언어로 붙인 기본 이름(utils/defaultNames.js의 종류).
 * @param {{ academyId?: string, locale?: string } | null | undefined} user 만든 사람
 * @param {string} kind
 * @param {Record<string, unknown>} [params]
 */
export const defaultNameFor = async (user, kind, params) => defaultName(kind, await localeOfUser(user), params);

/** 만든 사람과 주인이 다를 수 있는 것(남의 일정 동기화)은 주인의 언어로 붙인다. */
export const defaultNameForOwner = async (academyId, userId, kind, params) =>
  defaultName(kind, (await localesOfUsers(academyId, [userId]))(userId), params);
