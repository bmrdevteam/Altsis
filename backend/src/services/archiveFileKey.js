import { isAcademyFileKey } from "../utils/academyFileKey.js";

/**
 * Whether archive.data[label] holds a file whose S3 key matches.
 * Object archives: data[label][fieldLabel].key
 * Array archives: some row[fieldLabel].key
 *
 * @param {object|null|undefined} data
 * @param {string} label
 * @param {string} fieldLabel
 * @param {string} key
 * @returns {boolean}
 */
export const archiveSectionHasFileKey = (data, label, fieldLabel, key) => {
  if (!data || typeof data !== "object" || !label || !fieldLabel || !key) {
    return false;
  }
  const section = data[label];
  if (section == null) return false;

  const fieldHasKey = (field) =>
    !!field &&
    typeof field === "object" &&
    !Array.isArray(field) &&
    field.key === key;

  if (Array.isArray(section)) {
    return section.some((row) => fieldHasKey(row?.[fieldLabel]));
  }
  if (typeof section === "object") {
    return fieldHasKey(section[fieldLabel]);
  }
  return false;
};

/** 이 학원의 기록 파일(`{academyId}/archive/...`, _s3/archiveMulter.js)인지. */
export const isArchiveFileKey = (academyId, key) => isAcademyFileKey(academyId, "archive", key);

const rowsOf = (section) => (Array.isArray(section) ? section : [section]).filter((row) => row && typeof row === "object");

/**
 * 저장하려는 기록 값에서, 이 학원의 기록 파일이 아닌 파일이 새로 들어온 첫 칸 이름(없으면 null).
 * 이미 저장돼 있던 키는 그대로 두어도 된다: 옛 탭은 항목 전체를 다시 보내므로, 막으면 다른 칸도 고칠 수 없다.
 * @param {unknown} academyId
 * @param {unknown} current - 지금 저장된 항목 값
 * @param {{ changes?: object, data?: unknown }} sent - 요청 본문(services/archiveMerge.js의 변경, 또는 항목 전체)
 * @returns {string|null}
 */
export const foreignArchiveFileField = (academyId, current, { changes, data }) => {
  const stored = new Set(rowsOf(current).flatMap((row) => Object.values(row).map((cell) => cell?.key)));
  const rows = changes ? [...(changes.edited ?? []), ...(changes.added ?? [])].map((one) => one.values) : rowsOf(data);
  for (const row of rows) {
    for (const [field, cell] of Object.entries(row)) {
      if (cell?.key && !stored.has(cell.key) && !isArchiveFileKey(academyId, cell.key)) return field;
    }
  }
  return null;
};
