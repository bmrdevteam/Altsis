import type { TEditorMode } from "components/sheetBook/editorModes";
import { isXlsxName } from "components/sheetBook/bookFile";

/** 새 문서를 열 때 가지고 들어가는 것 */
export type TDocStart = {
  importedMarkdown?: string;
  importedTitle?: string;
  importedMode?: TEditorMode;
  /** 시트로 열 엑셀 파일 */
  importedFile?: File;
};

/** 고른 파일로 시작할 새 문서. 엑셀은 시트로, 나머지는 글로 연다. */
export const readDocStart = async (file: File): Promise<TDocStart> => {
  const importedTitle = file.name.replace(/\.(md|markdown|txt|xlsx)$/i, "");
  if (isXlsxName(file.name)) return { importedMode: "sheet", importedFile: file, importedTitle };
  return { importedMarkdown: await readText(file), importedTitle };
};

export const DOC_START_ACCEPT = ".md,.markdown,.txt,.xlsx";

const readText = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
