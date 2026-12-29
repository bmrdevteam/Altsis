import i18n from "i18n";

/** 기록 칸의 값을 사람이 읽는 글로 */
export const cellText = (value: any): string => {
  if (value === undefined || value === null || value === "") return i18n.t("pages:archive.conflict.blank");
  if (typeof value === "object") return value.originalName || i18n.t("pages:archive.conflict.file");
  return String(value);
};

/** 한 줄의 값을 이어 적는다 */
export const rowText = (row: Record<string, any> | null | undefined) =>
  Object.values(row ?? {})
    .filter((value) => value !== undefined && value !== null && value !== "")
    .map(cellText)
    .join(" · ") || i18n.t("pages:archive.conflict.blankRow");
