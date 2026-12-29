/** 파일의 바이트와 편집기의 내용을 서로 옮긴다. 시트·발표·홈페이지는 에디터의 원본(SOURCES)과 같은 길이다. */
import { isSourceMode } from "components/editorModes/editorModes";
import { SOURCES, TSourceContent } from "components/editorModes/sources";
import { fileNameOf } from "components/editorModes/fileName";
import i18n from "i18n";
import type { TDocStart } from "pages/boards/postMode/docStart";
import { decodeText } from "utils/decodeText";
import type { TFileMode, TNewFile } from "../driveKinds";

export type TContent = TSourceContent;

export const readContent = async (mode: TFileMode, bytes: ArrayBuffer): Promise<TContent> =>
  isSourceMode(mode) ? SOURCES[mode].fromBytes(bytes) : decodeText(bytes);

/** 저장할 파일. 이름은 자료의 이름 그대로 둔다. */
export const fileOfContent = async (mode: TFileMode, content: TContent, name: string): Promise<File> => {
  const made = isSourceMode(mode) ? await SOURCES[mode].toFile(content, name.replace(/\.[^.]+$/, "")) : (content as string);
  return new File([made], name, { type: isSourceMode(mode) ? SOURCES[mode].type : "text/plain" });
};

export const blankFile = async ({ mode, ext }: TNewFile, title: string): Promise<File> => {
  const name = `${title}.${ext}`;
  return fileOfContent(mode, isSourceMode(mode) ? SOURCES[mode].fromText("") : "", name);
};

/** 새 문서로 시작할 것(샘플)을 자료의 파일로. 원본 파일이 있으면 그대로 두고, 글이면 문서로 만든다. */
export const fileOfStart = async ({ importedFile, importedMarkdown = "", importedTitle = "" }: TDocStart): Promise<File> =>
  importedFile ?? fileOfContent("document", importedMarkdown, fileNameOf(importedTitle, i18n.t("editor:mode.document"), "md"));

/** 뽑은 글을 문서로. 글자가 마크다운 문법으로 읽히지 않게 하고, 줄마다 문단으로 둔다. */
export const documentOfText = (text: string): string =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      line
        .replace(/&/g, "&amp;")
        .replace(/[\\`*_[\]<>~$|]/g, "\\$&")
        .replace(/^([#+-]|=+$)/, "\\$1")
        .replace(/^(\d+)([.)])(?=\s|$)/, "$1\\$2"),
    )
    .join("\n\n");
