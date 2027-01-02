/** 파일을 자료 안에서 여는 법. 편집기가 있는 형식(backend services/drive/versions.js와 같다)과, 글자만 보이는 형식. */
import type { TSourceMode } from "components/editorModes/editorModes";
import { TDriveItem } from "types/drive";

/** 시트·발표·한글·홈페이지, 문서(마크다운), 서식 없는 글 */
export type TFileMode = TSourceMode | "document" | "text";

/** 편집기로 여는 파일 하나의 크기 */
export const EDIT_LIMIT_BYTES = 20 * 1024 * 1024;

const MODES: Record<string, TFileMode> = {
  xlsx: "sheet", pptx: "slides", hwp: "hwp", hwpx: "hwp", html: "site", htm: "site", md: "document", markdown: "document", txt: "text",
};
const TEXT_ONLY = new Set(["docx", "xlsm", "csv", "json"]);

/** 브라우저가 재생하는 영상(backend _s3/driveFiles.js VIEWABLE과 같다) */
const VIDEOS = new Set(["mp4", "webm"]);

/** 유형 그림(materialView FILE_ICON)이 따로 없는 형식. 홈페이지는 「만들기」 메뉴와 같은 그림이다 */
export const iconOfExt = (ext = ""): string | undefined => {
  if (VIDEOS.has(ext)) return "play";
  return MODES[ext] === "site" ? "globe" : undefined;
};

type TFileLike = Pick<TDriveItem, "kind" | "ext" | "size">;
const isSmall = ({ kind, size = 0 }: TFileLike) => kind === "file" && size <= EDIT_LIMIT_BYTES;

/** 편집기로 여는 형식. 편집기가 없거나 너무 크면 null */
export const modeOf = (item: TFileLike): TFileMode | null => (isSmall(item) && MODES[item.ext ?? ""]) || null;
export const isTextOnly = (item: TFileLike): boolean => isSmall(item) && TEXT_ONLY.has(item.ext ?? "");
/** 흘려 보내며 재생하므로 크기를 가리지 않는다 */
export const isVideo = ({ kind, ext }: TFileLike): boolean => kind === "file" && VIDEOS.has(ext ?? "");
/** 화면 가득 여는 파일. 그림·PDF 등은 지금까지의 미리보기로 연다. */
export const opensHere = (item: TFileLike): boolean => Boolean(modeOf(item)) || isTextOnly(item) || isVideo(item);
export const canEditHere = (item: TDriveItem): boolean => item.can.edit && Boolean(modeOf(item));

/** 「새로 만들기」로 만드는 문서. 차례는 메뉴의 차례다. */
export const NEW_FILES = [
  { mode: "document", ext: "md", icon: "menuBook" },
  { mode: "sheet", ext: "xlsx", icon: "table" },
  { mode: "slides", ext: "pptx", icon: "slides" },
  { mode: "hwp", ext: "hwpx", icon: "hwp" },
  { mode: "site", ext: "html", icon: "globe" },
] as const;
export type TNewFile = (typeof NEW_FILES)[number];
