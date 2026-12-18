/**
 * Alter 답 복사·내려받기.
 * - 복사: 화면에 그려진 답 그대로(서식 있는 HTML + 줄글). 워드·한글·메일에 붙이면 굵게·표가 살고,
 *   메신저처럼 글만 받는 곳에는 마크다운 기호 없는 글이 들어간다. 표는 칸 사이가 탭이라 엑셀에 붙여도 칸이 나뉜다.
 * - Word·엑셀: 서버(POST /ai/alter/answer-export)가 답 글을 정해진 블록 구조로 읽어 파일로 바꾼다.
 *   모델이 파일을 만들지 않으므로 파일 내용은 화면의 답과 같다.
 * - PDF: 같은 답 화면을 브라우저 인쇄로 저장한다(utils/printArea). 한글 글꼴을 서버에 싣지 않는다.
 */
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

const saveBlob = (blob: Blob, filename: string) => {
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
    throw new Error("서버에 닿지 못해 파일을 만들지 못했어요.");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.message || "파일을 만들지 못했어요.");
  }
  const blob = await res.blob();
  const name = filenameFromDisposition(res.headers.get("Content-Disposition")) || `${answerTitle(content) || "Alter 답"}.${format}`;
  saveBlob(blob, name);
};

/** 답 화면을 PDF로(인쇄 창에서 「PDF로 저장」). */
export const printAnswer = (root: HTMLElement | null, content: string) =>
  printArea(root, { title: answerTitle(content) || "Alter 답" });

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
 * 답을 클립보드에 넣는다. 서식(HTML)과 글을 함께 넣고, 안 되면 글만, 그것도 안 되면 옛 방식으로.
 * @returns 복사했으면 true
 */
export const copyAnswer = async (root: HTMLElement | null, content: string) => {
  // innerText는 줄바꿈·표 칸(탭)을 화면처럼 살린다. 없는 환경(jsdom)에서는 textContent로.
  const rendered = root ? root.innerText ?? root.textContent ?? "" : "";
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
