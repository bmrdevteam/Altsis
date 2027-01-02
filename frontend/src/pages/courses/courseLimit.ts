/** 수강정원을 적는 글. 정원 0은 「제한 없음」이다(Syllabus.limit). */
import i18n from "i18n";

/** 정원 칸: 「20」 또는 「제한 없음」 */
export const limitText = (limit: unknown) => (Number(limit) > 0 ? String(limit) : i18n.t("courses:c.noLimit"));

/** 수강/정원 칸: 「16/20」. 정원이 없으면 좁은 표에서도 읽히게 「16/-」 */
export const countLimitText = (count: unknown, limit: unknown) =>
  `${Number(count) || 0}/${Number(limit) > 0 ? limit : "-"}`;
