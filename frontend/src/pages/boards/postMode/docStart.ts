import { SOURCE_MODES, TEditorMode } from "components/editorModes/editorModes";
import { sourceModeOfName, SOURCES } from "components/editorModes/sources";

/** 새 문서를 열 때 가지고 들어가는 것 */
export type TDocStart = {
  importedMarkdown?: string;
  importedTitle?: string;
  importedMode?: TEditorMode;
  /** 그 모드로 열 원본 파일 */
  importedFile?: File;
};

/** 고른 파일로 시작할 새 문서. 엑셀은 시트로, 파워포인트는 발표로, HTML은 홈페이지로, 나머지는 글로 연다. */
export const readDocStart = async (file: File): Promise<TDocStart> => {
  const importedMode = sourceModeOfName(file.name);
  if (importedMode) return { importedMode, importedFile: file, importedTitle: file.name.replace(/\.[^.]+$/, "") };
  return { importedMarkdown: await readText(file), importedTitle: file.name.replace(/\.(md|markdown|txt)$/i, "") };
};

export const DOC_START_ACCEPT = [".md,.markdown,.txt", ...SOURCE_MODES.map((mode) => SOURCES[mode].accept)].join(",");

const readText = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
