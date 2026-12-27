import { documentOfText, readContent } from "components/drive/file/fileContent";
import { findLost, TLostPart } from "components/drive/file/lostParts";
import { isSourceMode, TEditorMode } from "components/editorModes/editorModes";
import { sourceModeOfName, SOURCES, TSourceContent } from "components/editorModes/sources";
import { siteDraft } from "components/sitePage/sitePage";
import { readDocumentFile } from "hooks/useSourceFileAPI";

/** 새 문서를 열 때 가지고 들어가는 것 */
export type TDocStart = {
  importedMarkdown?: string;
  importedTitle?: string;
  importedMode?: TEditorMode;
  /** 그 모드로 열 원본 파일 */
  importedFile?: File;
};

/** 문서로 여는 파일. 워드·한글은 서버가 읽는다. */
const DOCUMENT_FILES = [".docx", ".hwp", ".hwpx", ".md", ".markdown", ".txt"];
const extensionOf = (name: string) => (/\.[^.]+$/.exec(name)?.[0] ?? "").toLowerCase();

const documentOfFile = async (file: File): Promise<string> => {
  const extension = extensionOf(file.name);
  if (extension === ".md" || extension === ".markdown") return (await readContent("document", await file.arrayBuffer())) as string;
  if (extension === ".txt") return documentOfText((await readContent("text", await file.arrayBuffer())) as string);
  const read = await readDocumentFile(file);
  return "html" in read ? siteDraft(read.html) : documentOfText(read.text);
};

/** 고른 파일을 여는 모드. 열 수 없는 파일이면 null */
export const modeOfFile = ({ name }: Pick<File, "name">): TEditorMode | null =>
  sourceModeOfName(name) ?? (DOCUMENT_FILES.includes(extensionOf(name)) ? "document" : null);

/** 이 모드들로 여는 파일의 확장자(파일 고르는 창에 준다) */
export const acceptOf = (modes: readonly TEditorMode[]): string =>
  modes.map((mode) => (isSourceMode(mode) ? SOURCES[mode].accept : DOCUMENT_FILES.join(","))).join(",");

/** 고른 파일로 시작할 새 문서. 엑셀은 시트로, 파워포인트는 발표로, HTML은 홈페이지로, 나머지는 글로 연다. */
export const readDocStart = async (file: File): Promise<TDocStart> => {
  const importedTitle = file.name.replace(/\.[^.]+$/, "");
  const importedMode = sourceModeOfName(file.name);
  if (importedMode) return { importedMode, importedFile: file, importedTitle };
  return { importedMode: "document", importedMarkdown: await documentOfFile(file), importedTitle };
};

/** 쓰던 화면에 바로 넣을 내용 */
export type TOpenedStart = {
  mode: TEditorMode;
  content: TSourceContent;
  /** 고쳐 저장하면 사라지는 것 */
  lost: TLostPart[];
};

/** 시작할 것을 고치는 칸이 쓰는 내용으로 푼다. 읽지 못하는 파일이면 null */
export const openStart = async ({ importedMode, importedFile, importedMarkdown = "" }: TDocStart): Promise<TOpenedStart | null> => {
  if (!isSourceMode(importedMode) || !importedFile) return { mode: "document", content: importedMarkdown, lost: [] };
  const bytes = await importedFile.arrayBuffer();
  try {
    const content = await SOURCES[importedMode].fromBytes(bytes);
    return { mode: importedMode, content, lost: await findLost(importedMode, bytes) };
  } catch (error) {
    console.error(error);
    return null;
  }
};
