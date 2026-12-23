import i18n from "i18n";
import {
  TSchoolFormArchiveField,
  TSchoolFormArchiveItem,
  teacherArchiveAccess,
} from "types/schools";

/**
 * 이 기록 항목을 지금 사용자가 고칠 수 있는지(화면 기준). 교사 「보기만」 권한이면 false.
 * 저장은 서버(services/archiveAuthority.decideArchiveEdit)가 다시 판정한다.
 */
export const canEditArchiveItem = (
  item: Partial<TSchoolFormArchiveItem> | undefined,
  isManager: boolean
) =>
  (isManager && item?.authManager === "viewAndEdit") ||
  teacherArchiveAccess(item?.authTeacher).canEdit;

/** 기록 표(누적 항목)의 칸 머리. editable이 아니면 값을 글로만 보인다. */
export const archiveFieldColumns = (
  fields: TSchoolFormArchiveField[] | undefined,
  editable: boolean,
  visibleKeys?: Set<string>
) =>
  (fields ?? [])
    .filter((field) => !visibleKeys || visibleKeys.has(field.label))
    .map((field) => {
      if (!editable) return { text: field.label, key: field.label };
      if (field.type === "select") {
        return {
          text: field.label,
          whiteSpace: "pre",
          key: field.label,
          type: "select",
          option: field.options,
        };
      }
      if (field.type === "input-number") {
        return { text: field.label, whiteSpace: "pre", key: field.label, type: "input-number" };
      }
      return { byteCalc: true, text: field.label, key: field.label, type: field.type };
    });

/** 줄 수정 단추 칸. 고칠 수 있을 때만 붙인다. */
export const ARCHIVE_ROW_EDIT_COLUMN = {
  get text() {
    return i18n.t("pages:archive.col.edit");
  },
  type: "rowEdit",
  width: "72px",
  textAlign: "center",
  fontSize: "12px",
  btnStyle: {
    round: true,
    border: true,
    padding: "4px",
    color: "red",
    background: "#FFF1F1",
  },
  fontWeight: "600",
};
