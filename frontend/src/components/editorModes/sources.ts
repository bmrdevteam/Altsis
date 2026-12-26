import i18n from "i18n";
import { bookOfTables, isBlankBook, TBook } from "components/sheetBook/book";
import { bookFromBytes, bookToFile, isXlsxName, XLSX_TYPE } from "components/sheetBook/bookFile";
import { bookText, tablesOfMarkdown } from "components/sheetBook/cellText";
import { deckFromBytes, deckName, deckToFile, isPptxName, PPTX_TYPE, TDeckFile } from "components/deck/deckFile";
import { siteOfMarkdown } from "components/sitePage/markdownSite";
import { isBlankSite, isSiteName, siteFile, siteText, siteWords } from "components/sitePage/sitePage";
import { isSourceMode, SOURCE_MODES, TSourceMode } from "./editorModes";
import { fileNameOf } from "./fileName";

/** 화면에 연 원본. 시트는 책, 발표는 파일과 그 글, 홈페이지는 HTML 문서 글이다. */
export type TSourceContent = TBook | TDeckFile | string;

type TSource<T extends TSourceContent> = {
  icon: string;
  /** 고를 수 있는 파일 확장자 */
  accept: string;
  /** 내려받는 파일의 형식 */
  type: string;
  /** 넓은 화면에서만 고친다 */
  wideOnly: boolean;
  /** 올린 파일을 받은 그대로 둔다. 다시 만들면 화면이 모르는 서식이 빠진다. */
  keepsFile: boolean;
  /** 읽을 수 없는 파일일 때의 글(editor 사전의 열쇠) */
  unreadable: "sheet.formatFailed" | "slides.formatFailed" | "site.formatFailed";
  matches: (fileName: string) => boolean;
  fileName: (title: string) => string;
  fromBytes: (bytes: ArrayBuffer) => Promise<T>;
  /** 글(마크다운)로 새로 만든다. 빈 글이면 빈 원본 */
  fromText: (markdown: string) => T;
  toFile: (content: T, title: string) => Promise<File>;
  /** 원본에서 뽑은 글. 검색·Alter와 예전 화면이 읽는다. */
  toText: (content: T) => string;
  isBlank: (content: T) => boolean;
};

const sheetName = () => i18n.t("editor:sheet.defaultName");
const sheet: TSource<TBook> = {
  icon: "table",
  accept: ".xlsx",
  type: XLSX_TYPE,
  wideOnly: true,
  keepsFile: true,
  unreadable: "sheet.formatFailed",
  matches: isXlsxName,
  fileName: (title) => fileNameOf(title, i18n.t("editor:mode.sheet"), "xlsx"),
  fromBytes: (bytes) => bookFromBytes(bytes),
  fromText: (markdown) => bookOfTables(tablesOfMarkdown(markdown, sheetName()), sheetName()),
  toFile: (book, title) => bookToFile(book, sheet.fileName(title)),
  toText: bookText,
  isBlank: isBlankBook,
};

const slides: TSource<TDeckFile> = {
  icon: "slides",
  accept: ".pptx",
  type: PPTX_TYPE,
  wideOnly: true,
  keepsFile: true,
  unreadable: "slides.formatFailed",
  matches: isPptxName,
  fileName: deckName,
  fromBytes: deckFromBytes,
  fromText: (markdown) => ({ text: markdown.trim() }),
  toFile: deckToFile,
  toText: ({ text }) => text,
  isBlank: ({ text }) => !text,
};

const site: TSource<string> = {
  icon: "globe",
  accept: ".html,.htm",
  type: "text/html",
  wideOnly: false,
  keepsFile: false,
  unreadable: "site.formatFailed",
  matches: isSiteName,
  fileName: (title) => fileNameOf(title, i18n.t("editor:mode.site"), "html"),
  fromBytes: async (bytes) => new TextDecoder().decode(bytes),
  fromText: (markdown) => siteOfMarkdown(markdown, siteWords()),
  toFile: async (html, title) => siteFile(html, title, site.fileName(title)),
  toText: siteText,
  isBlank: (html) => isBlankSite(html, siteWords()),
};

/** 모드마다 원본 파일을 읽고 쓰는 법. 모드와 내용은 늘 짝지어 다니므로 여기서만 형을 푼다. */
export const SOURCES: Record<TSourceMode, TSource<any>> = { sheet, slides, site };

export const sourceModeOfName = (fileName: string): TSourceMode | null =>
  SOURCE_MODES.find((mode) => SOURCES[mode].matches(fileName)) ?? null;

/** 원본을 글로. 손대지 않은 원본이면 빈 글 */
export const sourceText = (mode: TSourceMode, content: TSourceContent): string =>
  SOURCES[mode].isBlank(content) ? "" : SOURCES[mode].toText(content);

/** 목록에서 문서 앞에 두는 아이콘 */
export const docIcon = (mode?: string): string => (isSourceMode(mode) ? SOURCES[mode].icon : "menuBook");
