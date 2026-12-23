import i18n from "i18n";
/**
 * 양식 표의 "파일셀" 헬퍼.
 * 셀 값은 업로드된 양식 첨부 목록(`TFileCellItem[]`)으로 저장된다.
 */

export type TFileCellAccept = "any" | "image";

export type TFileCellItem = {
  originalName: string;
  key: string;
  mimeType?: string;
  size?: number;
};

/** 서버(formMulter)와 같은 한도 */
export const MAX_FILE_CELL_BYTES = 20 * 1024 * 1024;
export const DEFAULT_FILE_CELL_MAX = 5;
export const FILE_CELL_MAX_LIMIT = 20;

const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "webp", "gif"]);

const extensionOf = (name: string): string => {
  const parts = String(name || "").split(".");
  return parts.length > 1 ? parts.pop()!.toLowerCase() : "";
};

export const isFileCellItem = (value: unknown): value is TFileCellItem =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  typeof (value as TFileCellItem).key === "string" &&
  !!(value as TFileCellItem).key.trim() &&
  typeof (value as TFileCellItem).originalName === "string";

/** 저장된 값을 안전한 목록으로 바꾼다 (잘못된 항목은 버린다) */
export const normalizeFileCellValue = (value: unknown): TFileCellItem[] =>
  Array.isArray(value) ? value.filter(isFileCellItem) : [];

export const isImageFileCellItem = (item: {
  originalName: string;
  mimeType?: string;
}): boolean => {
  const mime = String(item.mimeType || "").toLowerCase();
  if (mime.startsWith("image/")) return true;
  return IMAGE_EXT.has(extensionOf(item.originalName));
};

/** 셀 설정의 최대 개수 (1~20, 기본 5) */
export const resolveFileCellMax = (maxFiles: unknown): number => {
  const n = Math.floor(Number(maxFiles));
  if (!Number.isFinite(n) || n < 1) return DEFAULT_FILE_CELL_MAX;
  return Math.min(n, FILE_CELL_MAX_LIMIT);
};

export const fileCellAcceptAttr = (
  accept?: TFileCellAccept,
): string | undefined =>
  accept === "image" ? "image/png,image/jpeg,image/webp,image/gif" : undefined;

/**
 * 업로드 전 검사. 문제가 있으면 사용자에게 보일 문장을, 없으면 null을 돌려준다.
 */
export const validateFileCellUpload = (
  file: { name: string; size: number; type: string },
  options: { accept?: TFileCellAccept; currentCount: number; maxFiles: number },
): string | null => {
  if (options.currentCount >= options.maxFiles) {
    return i18n.t(options.maxFiles === 1 ? "editor:fileCell.maxFilesOne" : "editor:fileCell.maxFilesMany", { max: options.maxFiles });
  }
  if (file.size > MAX_FILE_CELL_BYTES) {
    return i18n.t("editor:fileCell.tooBig", { name: file.name });
  }
  if (
    options.accept === "image" &&
    !isImageFileCellItem({ originalName: file.name, mimeType: file.type })
  ) {
    return i18n.t("editor:fileCell.onlyImage", { name: file.name });
  }
  return null;
};

/**
 * 첨부 목록이면 "첨부 2개: a.pdf, b.png"처럼 요약하고, 아니면 null.
 * AI 문맥 등 값을 글로 바꿔야 하는 곳에서 쓴다.
 */
export const summarizeFileCellValue = (value: unknown): string | null => {
  if (!Array.isArray(value) || value.length === 0) return null;
  const items = normalizeFileCellValue(value);
  if (items.length !== value.length) return null;
  return `첨부 ${items.length}개: ${items.map((i) => i.originalName).join(", ")}`;
};
