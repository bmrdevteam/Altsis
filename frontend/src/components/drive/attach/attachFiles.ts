/** 자료를 글·채팅·양식에 붙일 파일로 읽는다. 내용을 새로 올리므로 붙인 파일은 자료와 따로인 사본이다. */
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";
import { TMaterial } from "types/material";

/** 글·채팅·양식이 받는 파일 하나의 크기 */
export const ATTACH_LIMIT_BYTES = 20 * 1024 * 1024;

const OFFICE = "application/vnd.openxmlformats-officedocument";
/** 받는 쪽이 아는 형식만. 나머지(HTML·CSV 등)는 형식을 밝히지 않는 파일로 보낸다. */
const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  hwp: "application/vnd.hancom.hwp",
  docx: `${OFFICE}.wordprocessingml.document`,
  xlsx: `${OFFICE}.spreadsheetml.sheet`,
  pptx: `${OFFICE}.presentationml.presentation`,
  zip: "application/zip",
  txt: "text/plain",
  md: "text/plain",
};
export const fileTypeOf = (name: string): string =>
  TYPES[/\.([^.]+)$/.exec(name)?.[1].toLowerCase() ?? ""] ?? "application/octet-stream";

/** 그림만 받는 칸에서 고를 수 있는 이름인가 */
export const isPictureName = (name: string): boolean => fileTypeOf(name).startsWith("image/");
/** 파일 칸의 accept(".pdf,.docx")에 적힌 확장자만 고르게 한다. 형식 이름(text/plain)은 건너뛴다. */
export const namesOf = (accept: string) => {
  const endings = accept.split(",").filter((one) => one.startsWith("."));
  return (name: string): boolean => endings.some((ending) => name.toLowerCase().endsWith(ending));
};

/** 붙이려고 고른 것 하나. id는 자료의 id이거나 받은 파일의 id다. */
export type TAttachPick = { id: string; name: string; size?: number; read: () => Promise<ArrayBuffer> };

export const pickOfItem = ({ id, name, size }: TDriveItem): TAttachPick => ({ id, name, size, read: () => DriveAPI.RContent(id) });
export const pickOfReceived = ({ id, name, size }: TMaterial): TAttachPick => ({ id, name, size, read: () => DriveAPI.RReceivedContent(id) });

/** 고른 차례대로 하나씩 읽는다(큰 파일 여러 개를 한꺼번에 받지 않는다). */
export const readPicks = async (picks: TAttachPick[]): Promise<File[]> => {
  const files: File[] = [];
  for (const { name, read } of picks) files.push(new File([await read()], name, { type: fileTypeOf(name) }));
  return files;
};
