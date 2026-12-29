/**
 * Alter 답 복사·내려받기.
 * - 복사: 화면에 그려진 답 그대로(서식 있는 HTML + 줄글). 워드·한글·메일에 붙이면 굵게·표가 살고,
 *   메신저처럼 글만 받는 곳에는 마크다운 기호 없는 글이 들어간다. 표는 칸 사이가 탭이라 엑셀에 붙여도 칸이 나뉜다.
 * - Word·엑셀: 서버(POST /ai/alter/answer-export)가 답 글을 정해진 블록 구조로 읽어 파일로 바꾼다.
 *   모델이 파일을 만들지 않으므로 파일 내용은 화면의 답과 같다.
 * - PDF: 같은 답 화면을 브라우저 인쇄로 저장한다(utils/printArea). 한글 글꼴을 서버에 싣지 않는다.
 */
import i18n from "i18n";
import { alterErrorText } from "./alterError";
import { printArea } from "utils/printArea";

export type TAnswerFileFormat = "docx" | "xlsx";

const alterApiBase = () => `${process.env.REACT_APP_SERVER_URL}/api/ai`;

const TABLE_DELIM = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/m;
const LONG_ANSWER_CHARS = 300;

/** 어떤 내려받기를 보일지. 짧은 한두 줄 답에는 복사만 둔다. */
export const answerShape = (content: string) => {
  const text = String(content || "");
  const hasTable = TABLE_DELIM.test(text) || /<table\b/i.test(text);
  const listItems = (text.match(/^\s*(?:[-*+]|\d{1,3}[.)])\s+\S/gm) || []).length;
  const hasHeading = /^#{1,6}\s+\S/m.test(text) || /<h[1-6]\b/i.test(text);
  const isDocument = hasTable || hasHeading || listItems >= 3 || text.trim().length >= LONG_ANSWER_CHARS;
  return { hasTable, isDocument };
};

const stripInline = (line: string) =>
  line
    .replace(/<[^>]+>/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~#>|]+/g, "")
    .replace(/^\s*(?:[-+]|\d{1,3}[.)])\s+/, "")
    .replace(/\s+/g, " ")
    .trim();

const TABLE_DELIM_ALL = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/gm;
const HEADING_LINE = /^#{1,6}\s+\S/m;
/**
 * 결과 카드로 접는 기준. 제목이 있는 긴 답이나 아주 긴 답, 표가 여럿이면서 긴 답. 글자는 표 밖의 줄글만 센다.
 * 표가 둘이면 길이와 상관없이 접어, 6명 채점표를 부탁한 교사에게 글도 표도 없이 카드 하나만 보였다(2026-12-29 #2847 59·60·63묶음).
 * 표 안의 글자까지 세자, 7명 채점표에 제목 한 줄이 붙은 날에만 다시 카드로 접혔다(같은 날 77묶음). 표는 한눈에 훑으므로 줄이 아주 많을 때만 접는다.
 */
const CARD_WITH_HEADING_CHARS = 700;
const CARD_WITH_TABLES_CHARS = 900;
const CARD_CHARS = 1400;
const CARD_TABLE_ROWS = 40;
const LEAD_MAX_CHARS = 240;

export type TAnswerLayout = {
  /** inline: 말풍선에 다 그린다. card: 한두 줄 요약과 결과 카드, 누르면 전체 보기. */
  mode: "inline" | "card";
  /** card일 때 말풍선에 남길 첫 문단(없으면 ""). */
  lead: string;
  title: string;
  tableCount: number;
};

/** 코드 블록을 빼고 본 글(표·제목 세기에 쓴다). */
const withoutFences = (text: string) => text.replace(/(```|~~~)[\s\S]*?\1/g, "");

const HTML_TABLE = /<table\b[\s\S]*?<\/table>/gi;
const PIPE_ROW = /^\s*\|.*\|\s*$/gm;
const tableRows = (text: string) => (text.match(PIPE_ROW) || []).length + (text.match(/<tr\b/gi) || []).length;
const proseLength = (text: string) => text.replace(HTML_TABLE, "").replace(PIPE_ROW, "").replace(TABLE_DELIM_ALL, "").replace(/[|*#`]/g, "").replace(/\s+/g, " ").trim().length;

/** 첫 문단: 제목·표·목록·코드가 오기 전의 첫 글 묶음. 너무 길면 요약이 아니므로 비운다. */
const leadParagraph = (text: string) => {
  const first = text.trim().split(/\n\s*\n/)[0] || "";
  if (!first.trim()) return "";
  if (/^\s*(#{1,6}\s|\||[-*+]\s|\d{1,3}[.)]\s|```|~~~|<)/.test(first)) return "";
  if (first.includes("|")) return "";
  return first.trim().length <= LEAD_MAX_CHARS ? first.trim() : "";
};

/**
 * 답을 말풍선에 다 그릴지, 결과 카드로 접을지. 짧은 답과 작은 표는 그대로 두고,
 * 문서처럼 긴 답만 카드로 접어 대화가 길어지지 않게 한다.
 * @param isHtmlDocument Alter가 HTML 문서로 쓴 답이면 true(늘 카드).
 */
export const answerLayout = (content: string, isHtmlDocument = false): TAnswerLayout => {
  const text = String(content || "");
  const plain = withoutFences(text);
  const tableCount = (plain.match(TABLE_DELIM_ALL) || []).length + (plain.match(/<table\b/gi) || []).length;
  const length = proseLength(text);
  const hasHeading = HEADING_LINE.test(plain);
  const card =
    isHtmlDocument || length >= CARD_CHARS || tableRows(plain) >= CARD_TABLE_ROWS || (hasHeading && length >= CARD_WITH_HEADING_CHARS) || (tableCount >= 2 && length >= CARD_WITH_TABLES_CHARS);
  const lead = card && !isHtmlDocument ? leadParagraph(text) : "";
  const found = answerTitle(text);
  // 제목 없는 답은 첫 줄이 곧 제목이다. 그 줄을 이미 말풍선에 남겼으면 카드에는 같은 글을 되풀이하지 않는다.
  const title = !found || (lead && lead.startsWith(found)) ? i18n.t("alter:answer.wholeTitle") : found;
  return { mode: card ? "card" : "inline", lead, title, tableCount };
};

/** 결과 카드 아래 줄: 종류와 표 수. */
export const answerCardMeta = (layout: TAnswerLayout) =>
  layout.tableCount ? i18n.t(layout.tableCount === 1 ? "alter:answer.kindDocTablesOne" : "alter:answer.kindDocTablesMany", { n: layout.tableCount }) : i18n.t("alter:answer.kindDoc");

/** 파일·인쇄 제목: 첫 제목, 없으면 첫 줄(서버 titleFromBlocks와 같은 기준). */
export const answerTitle = (content: string) => {
  const text = String(content || "").trim();
  const heading = text.match(/^#{1,6}\s+(.+)$/m)?.[1] || text.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i)?.[1];
  const source = heading || text.split("\n").find((line) => stripInline(line)) || "";
  return stripInline(source).slice(0, 60);
};

/** Content-Disposition에서 파일 이름. UTF-8 이름(filename*)을 먼저 본다. */
export const filenameFromDisposition = (header: string | null) => {
  if (!header) return "";
  const star = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (star) {
    try {
      return decodeURIComponent(star[1].trim());
    } catch {
      /* 아래 옛 이름으로 */
    }
  }
  return header.match(/filename="([^"]+)"/i)?.[1] || "";
};

export const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** 서버에서 파일을 만들어 내려받는다. 실패하면 사용자에게 보일 한국어 문장으로 던진다. */
export const downloadAnswerFile = async (content: string, format: TAnswerFileFormat) => {
  let res: Response;
  try {
    res = await fetch(`${alterApiBase()}/alter/answer-export`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, format }),
    });
  } catch {
    throw new Error(i18n.t("alter:answer.unreachable"));
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(alterErrorText(data, i18n.t("alter:answer.fileFailed")));
  }
  const blob = await res.blob();
  const name = filenameFromDisposition(res.headers.get("Content-Disposition")) || `${answerTitle(content) || i18n.t("alter:answer.defaultName")}.${format}`;
  saveBlob(blob, name);
};

/** 답 화면을 PDF로(인쇄 창에서 「PDF로 저장」). */
export const printAnswer = (root: HTMLElement | null, content: string) =>
  printArea(root, { title: answerTitle(content) || i18n.t("alter:answer.defaultName") });

/** 복사할 HTML: 화면 조작용 버튼·앱 틀은 뺀다. */
const copyHtml = (root: HTMLElement) => {
  const clone = root.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("button, iframe, script, style, [aria-hidden='true']").forEach((node) => node.remove());
  return clone.innerHTML;
};

const legacyCopy = (text: string) => {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
};

/**
 * 그려진 화면이 없을 때(접힌 카드) 복사할 글. 마크다운 기호를 걷고, 표는 칸 사이를 탭으로 둔다.
 */
export const answerPlainText = (content: string) =>
  String(content || "")
    .split("\n")
    .filter((line) => !/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line))
    .filter((line) => !/^\s*(```|~~~)/.test(line))
    .map((line) => {
      if (line.trim().startsWith("|")) {
        return line
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((cell) => stripInline(cell))
          .join("\t");
      }
      const bullet = /^\s*[-*+]\s+/.test(line) ? "• " : "";
      const number = line.match(/^\s*(\d{1,3}[.)])\s+/)?.[1];
      const body = stripInline(line);
      if (number) return `${number} ${body}`;
      return body ? `${bullet}${body}` : "";
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/**
 * 답을 클립보드에 넣는다. 서식(HTML)과 글을 함께 넣고, 안 되면 글만, 그것도 안 되면 옛 방식으로.
 * @returns 복사했으면 true
 */
export const copyAnswer = async (
  root: HTMLElement | null,
  content: string,
  options: { rendered?: boolean } = {}
) => {
  // innerText는 줄바꿈·표 칸(탭)을 화면처럼 살린다. 없는 환경(jsdom)에서는 textContent로.
  // 화면에 그리지 않은 본문(접힌 카드)은 innerText가 줄을 잃으므로 답 글에서 만든다.
  const useRendered = options.rendered !== false;
  const rendered = root && useRendered ? root.innerText ?? root.textContent ?? "" : useRendered ? "" : answerPlainText(content);
  const text = (rendered || content || "").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) return false;
  const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (root && clipboard?.write && typeof ClipboardItem !== "undefined") {
    try {
      await clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([copyHtml(root)], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return true;
    } catch {
      /* 글만 넣어 본다 */
    }
  }
  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      /* 옛 방식 */
    }
  }
  return legacyCopy(text);
};

/** 글(코드 등)만 그대로 클립보드에 넣는다. @returns 복사했으면 true */
export const copyPlainText = async (text: string) => {
  if (!text) return false;
  const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      /* 옛 방식 */
    }
  }
  return legacyCopy(text);
};
