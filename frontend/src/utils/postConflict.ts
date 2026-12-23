import i18n from "i18n";
import { intlLocale } from "i18n/format";
/** 서버가 게시글 동시 수정을 알릴 때 쓰는 message 값 */
export const POST_CONFLICT = "POST_CONFLICT";

export type TPostConflict = {
  revision?: number;
  updatedAt?: string | null;
  lastEditorName?: string | null;
};

/** UPost가 409 POST_CONFLICT로 거절됐으면 서버가 준 정보를, 아니면 null */
export const readPostConflict = (err: any): TPostConflict | null => {
  const res = err?.response;
  if (res?.status !== 409 || res?.data?.message !== POST_CONFLICT) return null;
  return res.data as TPostConflict;
};

const formatSavedAt = (updatedAt?: string | null) => {
  if (!updatedAt) return "";
  const d = new Date(updatedAt);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = d.toLocaleDateString(intlLocale(), { month: "long", day: "numeric" });
  return `${day} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** 덮어쓸지 묻는 확인 창 문구 */
export const postConflictMessage = (conflict: TPostConflict) => {
  const name = conflict.lastEditorName;
  const when = formatSavedAt(conflict.updatedAt);
  const first = name
    ? when ? i18n.t("common:conflict.postByAt", { name, when }) : i18n.t("common:conflict.postBy", { name })
    : when ? i18n.t("common:conflict.postOtherAt", { when }) : i18n.t("common:conflict.postOther");
  return [
    first,
    "",
    i18n.t("common:conflict.postConfirm"),
    i18n.t("common:conflict.postCancel"),
  ].join("\n");
};

/** 서버가 양식 응답(시트 행) 동시 수정을 알릴 때 쓰는 message 값 */
export const ROW_CONFLICT = "ROW_CONFLICT";

/** 응답 저장이 409 ROW_CONFLICT로 거절됐는지 */
export const isRowConflict = (err: any) =>
  err?.response?.status === 409 &&
  err?.response?.data?.message === ROW_CONFLICT;

/** 응답을 덮어쓸지 묻는 확인 창 문구 */
export const rowConflictMessage = (updatedAt?: string | null) => {
  const when = formatSavedAt(updatedAt);
  return [
    when ? i18n.t("common:conflict.rowAt", { when }) : i18n.t("common:conflict.row"),
    i18n.t("common:conflict.rowWhy"),
    "",
    i18n.t("common:conflict.rowConfirm"),
    i18n.t("common:conflict.rowCancel"),
  ].join("\n");
};
