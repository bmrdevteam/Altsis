/** 자료의 파일을 문서(마크다운)나 새 글로 옮긴다. 원본은 그대로 있고, 옮긴 것은 그때의 내용으로 따로 남는다. */
import { isSourceMode } from "components/editorModes/editorModes";
import { sourceDraft, SOURCES } from "components/editorModes/sources";
import { siteDraft } from "components/sitePage/sitePage";
import { DriveAPI } from "hooks/useDriveAPI";
import type { TDocStart } from "pages/boards/postMode/docStart";
import { TDriveItem } from "types/drive";
import { modeOf } from "../driveKinds";
import { documentOfText, readContent } from "./fileContent";

type TNamed = Pick<TDriveItem, "id" | "kind" | "name" | "ext" | "size">;

export const isWord = ({ ext }: Pick<TDriveItem, "ext">): boolean => ext === "docx";

/** 문서로 바꿀 때 제목·목록·표·그림이 남는 파일 */
export const keepsLook = (item: Pick<TDriveItem, "kind" | "ext" | "size">): boolean => isWord(item) || modeOf(item) === "hwp";

/** 문서 편집기로 열지 못하는 파일을 문서로. 워드와 한글은 제목·목록·표·그림을 살리고, 나머지는 글자만 옮긴다. */
export const documentOfItem = async (item: TNamed): Promise<string> => {
  if (modeOf(item) === "hwp") {
    try {
      return await sourceDraft("hwp", await SOURCES.hwp.fromBytes(await DriveAPI.RContent(item.id)));
    } catch (error) {
      console.warn("HWP_DRAFT", error);
    }
  }
  return isWord(item) ? siteDraft(await DriveAPI.RHtml(item.id)) : documentOfText((await DriveAPI.RText(item.id)).text);
};

/** 이 파일의 내용으로 시작할 새 글. 시트·발표·한글·홈페이지는 그 모드의 원본 파일로 연다. */
export const publishStart = async (item: TNamed): Promise<TDocStart> => {
  const importedTitle = item.name.replace(/\.[^.]+$/, "");
  const mode = modeOf(item);
  if (!mode) return { importedMode: "document", importedTitle, importedMarkdown: await documentOfItem(item) };
  const bytes = await DriveAPI.RContent(item.id);
  if (isSourceMode(mode)) return { importedMode: mode, importedTitle, importedFile: new File([bytes], item.name) };
  const text = (await readContent(mode, bytes)) as string;
  return { importedMode: "document", importedTitle, importedMarkdown: mode === "text" ? documentOfText(text) : text };
};
