/** 파일의 바이트와 편집기의 내용을 서로 옮긴다. 시트·발표·홈페이지는 에디터의 원본(SOURCES)과 같은 길이다. */
import { isSourceMode } from "components/editorModes/editorModes";
import { SOURCES, TSourceContent } from "components/editorModes/sources";
import type { TFileMode, TNewFile } from "../driveKinds";

export type TContent = TSourceContent;

/** 서식 없는 글은 UTF-8이 아니면 예전 윈도우의 한글(EUC-KR)로 읽는다. 저장은 늘 UTF-8이다. */
const decode = (bytes: ArrayBuffer): string => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
};

export const readContent = async (mode: TFileMode, bytes: ArrayBuffer): Promise<TContent> =>
  isSourceMode(mode) ? SOURCES[mode].fromBytes(bytes) : decode(bytes);

/** 저장할 파일. 이름은 자료의 이름 그대로 둔다. */
export const fileOfContent = async (mode: TFileMode, content: TContent, name: string): Promise<File> => {
  const made = isSourceMode(mode) ? await SOURCES[mode].toFile(content, name.replace(/\.[^.]+$/, "")) : (content as string);
  return new File([made], name, { type: isSourceMode(mode) ? SOURCES[mode].type : "text/plain" });
};

export const blankFile = async ({ mode, ext }: TNewFile, title: string): Promise<File> => {
  const name = `${title}.${ext}`;
  return fileOfContent(mode, isSourceMode(mode) ? SOURCES[mode].fromText("") : "", name);
};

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
