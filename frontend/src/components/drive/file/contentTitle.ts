/** 고친 내용에서 제목을 찾는다. 새로 만든 파일의 이름을 처음 저장할 때 정하는 데 쓴다(useAutoName.ts). */
import type { TDeckFile } from "components/deck/deckFile";
import { splitPictures } from "components/editorModes/pictures";
import type { THwpFile } from "components/hwp/hwpFile";
import { sheetsOf, TBook, usedSize } from "components/sheetBook/book";
import { cellText } from "components/sheetBook/cellText";
import { siteWords } from "components/sitePage/sitePage";
import { answerTitle } from "layout/navbar/alterUi/answerExport";
import { withoutDocumentParts } from "utils/documentParts";
import type { TFileMode } from "../driveKinds";
import type { TContent } from "./fileContent";

/** 이름으로 쓰기에 알맞은 길이. 첫 줄이 제목이 아니라 긴 문장일 때도 있다. */
const MAX_TITLE = 60;

const firstLine = (text: string) => text.split("\n").find((line) => line.trim()) ?? "";

/** 표 위에 한 칸만 쓴 줄이 있으면 그것이 제목이다. 여러 칸이면 표의 머리줄이라 쓰지 않는다. */
const bookTitle = (book: TBook) => {
  const sheet = sheetsOf(book).find(({ hidden }) => !hidden);
  if (!sheet) return "";
  const { rows, columns } = usedSize(sheet);
  for (let r = 0; r < rows; r += 1) {
    const written = Array.from({ length: columns }, (_, c) => cellText(book, sheet.cellData[r]?.[c]).trim()).filter(Boolean);
    if (written.length) return written.length === 1 && Number.isNaN(Number(written[0])) ? written[0] : "";
  }
  return "";
};

/** 처음부터 들어 있던 「제목」「소제목」은 쓴 것이 아니다 */
const siteTitle = (html: string) => {
  const { title, heading } = siteWords();
  const written = Array.from(new DOMParser().parseFromString(html, "text/html").querySelectorAll("h1, h2"))
    .map(({ tagName, textContent }) => ({ tagName, text: textContent?.trim() ?? "" }))
    .filter(({ text }) => text && text !== title && text !== heading);
  return (written.find(({ tagName }) => tagName === "H1") ?? written[0])?.text ?? "";
};

const find = (mode: TFileMode, content: TContent): string => {
  if (mode === "slides") return (content as TDeckFile).title ?? "";
  if (mode === "sheet") return bookTitle(content as TBook);
  if (mode === "site") return siteTitle(content as string);
  if (mode === "hwp") return firstLine((content as THwpFile).text);
  return answerTitle(splitPictures(withoutDocumentParts(content as string)).text);
};

/** 내용의 제목. 찾지 못하면 빈 글 */
export const titleOfContent = (mode: TFileMode, content: TContent): string => find(mode, content).replace(/\s+/g, " ").trim().slice(0, MAX_TITLE).trim();
