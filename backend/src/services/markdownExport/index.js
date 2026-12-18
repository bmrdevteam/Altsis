/**
 * 답 글 → 내려받을 파일. 화면의 답(마크다운·HTML 문서)을 정해진 블록 구조로 읽은 뒤(blocks.js)
 * 그 구조에서만 Word·엑셀 파일을 만든다. 모델은 파일을 만들지 않는다.
 * PDF는 브라우저가 같은 답 화면을 인쇄해 만든다(한글 글꼴을 서버에 싣지 않으려고, frontend answerExport).
 */
import { parseBlocks, titleFromBlocks } from "./blocks.js";
import { blocksToDocx } from "./docx.js";
import { blocksToXlsx } from "./xlsx.js";

export { parseBlocks, titleFromBlocks } from "./blocks.js";

export const MAX_EXPORT_CHARS = 200_000;

export const EXPORT_FORMATS = Object.freeze({
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", build: blocksToDocx },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", build: blocksToXlsx },
});

/** 파일 이름에 못 쓰는 글자를 걷는다. 비면 fallback. */
export const fileBaseName = (title, fallback) =>
  String(title || "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 80) || fallback;

/**
 * @param {{ content: string, title?: string, format: "docx" | "xlsx", fallbackName?: string }} input
 * @returns {{ buffer: Buffer, mime: string, filename: string, blocks: number }}
 */
export const exportMarkdown = ({ content, title = "", format, fallbackName = "answer" }) => {
  const spec = EXPORT_FORMATS[format];
  if (!spec) throw new Error(`unknown export format: ${format}`);
  const blocks = parseBlocks(String(content || "").slice(0, MAX_EXPORT_CHARS));
  const docTitle = String(title || "").trim() || titleFromBlocks(blocks);
  const buffer = spec.build(blocks, { title: String(title || "").trim() });
  return { buffer, mime: spec.mime, filename: `${fileBaseName(docTitle, fallbackName)}.${format}`, blocks: blocks.length };
};
