/**
 * 알림을 받는 사람들의 언어. 학원 한 번 + 사용자 묶음 조회 한 번으로 정한다.
 * 학원 스위치(i18nEnabled)가 꺼져 있으면 사용자를 읽지 않고 모두 한국어다(utils/locale.js).
 */
import { Academy, User } from "../models/index.js";
import { DEFAULT_LOCALE, resolveLocale } from "../utils/locale.js";

/**
 * @param {string} academyId
 * @param {Array<*>} userIds - user._id 목록(ObjectId 또는 글자)
 * @returns {Promise<Map<string, "ko"|"en">>} String(user._id) → 언어. 찾지 못한 사용자는 학원 기본값
 */
export const recipientLocales = async (academyId, userIds) => {
  const ids = [...new Set((userIds || []).filter(Boolean).map(String))];
  const out = new Map();
  if (ids.length === 0) return out;

  const academy = await Academy.findOne({ academyId }).select("i18nEnabled defaultLocale").lean();
  if (academy?.i18nEnabled !== true) {
    for (const id of ids) out.set(id, DEFAULT_LOCALE);
    return out;
  }
  const users = await User(academyId).find({ _id: { $in: ids } }).select("locale").lean();
  const byId = new Map((users || []).map((user) => [String(user._id), user]));
  for (const id of ids) out.set(id, resolveLocale({ user: byId.get(id), academy }));
  return out;
};
