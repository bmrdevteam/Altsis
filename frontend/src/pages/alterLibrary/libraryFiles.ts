import i18n from "i18n";
import { messageFromResponseOrError } from "hooks/_message";
import { TAiLibraryItem } from "types/schools";
import { INSTRUCTION_CHAR_HINT, isSchoolOfficialItem, skillLabel } from "./libraryFilters";

/** 서버가 거절한 까닭. 자리가 없는 스킬은 이름을 붙인다. */
export const libraryErrorText = (err: unknown): string => {
  const data = (err as { response?: { data?: { code?: string; skill?: string; params?: { n?: number } } } })?.response?.data;
  if (data?.code === "LIBRARY_SKILL_FULL" && data.skill) {
    return i18n.t("pages:alterLibrary.skillFull", { skill: skillLabel(data.skill), n: data.params?.n ?? 0 });
  }
  return messageFromResponseOrError(err, i18n.t("common:err.UNKNOWN"));
};

export const alertLibraryError = (err: unknown) => alert(libraryErrorText(err));

/** 서버가 글자를 읽는 형식(backend/src/utils/documentText.js). */
export const LIBRARY_FILE_ACCEPT = ".pdf,.hwp,.hwpx,.docx,.xlsx,.pptx,.md,.txt,.csv";
/** 글 칸과 서버의 지침 저장 상한(PROMPT_LIMITS.LIBRARY_INSTRUCTION_CHARS). */
export const INSTRUCTION_MAX_CHARS = 8000;
/** 챗봇은 지침을 더 길게 싣는다(PROMPT_LIMITS.CHAT_GUIDELINES_TOTAL_CHARS). */
const CHAT_INSTRUCTION_CHARS = 8000;
/** 스캔본이라고 볼 글자 수(서버 libraryExtractNotice의 SHORT_PDF_CHARS). */
const SHORT_PDF_CHARS = 80;

export const extensionOf = (name?: string) => /\.([^./\\]+)$/.exec(name || "")?.[1]?.toLowerCase() || "";
export const withoutExtension = (name: string) => name.replace(/\.[^./\\]+$/, "") || name;

export const isPdfItem = (item: TAiLibraryItem) => !!item.fileKey && extensionOf(item.fileName) === "pdf";

/** 파일은 있는데 AI가 읽을 글자가 없는 항목(스캔한 PDF, 잠긴 파일). */
export const hasNoText = (item: TAiLibraryItem) => {
  if (!item.fileKey) return false;
  const length = (item.content || "").trim().length;
  return isPdfItem(item) ? length < SHORT_PDF_CHARS : length === 0;
};

/**
 * 파일에서 뽑은 줄글인가. 줄과 칸(탭)이 뜻을 가지므로 마크다운으로 그리거나 서식 편집기에 넣지 않는다
 * (줄이 이어 붙고 표가 풀린다). 마크다운 파일과, 편집기에서 고쳐 태그가 든 글은 아니다.
 */
export const isPlainFileText = (item?: TAiLibraryItem | null) =>
  !!item?.fileKey && !["md", "markdown"].includes(extensionOf(item.fileName)) && !/<\/?[a-z][^>]*>/i.test(item.content || "");

export type TTextBlock = { rows: string[][] } | { text: string };

/** 줄글을 글과 표로 나눈다. 탭이 든 줄이 둘 이상 이어지면 표다. */
export const textBlocks = (content: string): TTextBlock[] => {
  const blocks: TTextBlock[] = [];
  let lines: string[] = [];
  let rows: string[] = [];
  const flushLines = () => {
    if (lines.join("").trim()) blocks.push({ text: lines.join("\n") });
    lines = [];
  };
  const flushRows = () => {
    if (rows.length > 1) {
      flushLines();
      blocks.push({ rows: rows.map((row) => row.split("\t")) });
    } else lines.push(...rows);
    rows = [];
  };
  content.split("\n").forEach((line) => {
    if (line.includes("\t")) rows.push(line);
    else {
      flushRows();
      lines.push(line);
    }
  });
  flushRows();
  flushLines();
  return blocks;
};

export type TSkillUsage = { skill: string; used: number; max: number };

/**
 * 스킬마다 연결된 학교 공식 지침의 길이 합. 상한을 넘으면 서버가 뒤를 자른다(backend guidelines.js·promptPack.js).
 * 지침은 「### 제목」 줄을 붙여 이어 보내므로 그 길이도 센다.
 */
export const instructionUsage = (
  items: TAiLibraryItem[],
  draft: { itemId?: string; title: string; content: string; skillTags: string[] }
): TSkillUsage[] => {
  const size = (title: string, content: string) => (content.trim() ? title.trim().length + content.trim().length + 5 : 0);
  return draft.skillTags.map((skill) => ({
    skill,
    max: skill === "chat" ? CHAT_INSTRUCTION_CHARS : INSTRUCTION_CHAR_HINT,
    used: items
      .filter((it) => it._id !== draft.itemId && it.kind === "instruction" && isSchoolOfficialItem(it) && (it.skillTags as string[] | undefined)?.includes(skill))
      .reduce((sum, it) => sum + size(it.title || "", it.content || ""), size(draft.title, draft.content)),
  }));
};

/** 파일 이름에 쓸 수 없는 글자를 뺀다. */
export const safeFileName = (title: string) => title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);

const clickLink = (href: string, download?: string) => {
  const link = document.createElement("a");
  link.href = href;
  if (download) link.download = download;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
};

/** 글로 쓴 항목을 마크다운 파일로 내려받는다(본문은 이미 마크다운이다). */
export const downloadAsMarkdown = (item: TAiLibraryItem) => {
  const url = URL.createObjectURL(new Blob([item.content || ""], { type: "text/markdown;charset=utf-8" }));
  clickLink(url, `${safeFileName(item.title || "") || i18n.t("pages:alterLibrary.untitled")}.md`);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** 받는 주소(attachment)를 누른다. 화면은 그대로 있다. */
export const downloadFromUrl = (url: string) => clickLink(url);

/** 새 창을 먼저 열고 주소를 채운다. 주소를 기다린 뒤에 열면 브라우저가 팝업으로 막는다. */
export const openInNewWindow = async (load: () => Promise<string>) => {
  const opened = window.open("", "_blank");
  try {
    const url = await load();
    if (opened) {
      opened.opener = null;
      opened.location.href = url;
    } else window.location.assign(url);
  } catch (err) {
    opened?.close();
    alertLibraryError(err);
  }
};

/** 이 브라우저가 화면 안에서 PDF를 넘겨 볼 수 있는가. 휴대폰은 첫 쪽만 보이거나 비어 보여 새 창으로 연다. */
export const canShowPdfInline = () =>
  (navigator as Navigator & { pdfViewerEnabled?: boolean }).pdfViewerEnabled !== false &&
  !window.matchMedia?.("(max-width: 768px)")?.matches;
