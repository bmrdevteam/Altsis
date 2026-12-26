/**
 * 올린 문서에서 글을 꺼내는 한 곳. Alter 대화 첨부, AI 라이브러리, 학기 참고 자료가 함께 쓴다.
 *
 * 전에는 라이브러리만 옛 방식(textExtractor)으로 읽어, PDF 표의 칸이 붙고 HWP는 이진 파일을 글자로 읽어 깨졌다.
 * 브라우저가 주는 mime은 자주 비거나 틀리므로(.hwp, .md) 확장자를 먼저 본다.
 */
import { pdfText } from "./pdfText.js";
import { docxText, hwpText, hwpxText, plainText, pptxText, xlsxText } from "./officeText.js";

/** 확장자로 정해지는 문서 읽기. 표의 줄과 칸을 지킨다. */
const READERS = {
  pdf: (buffer) => pdfText(buffer),
  docx: docxText,
  hwp: hwpText,
  hwpx: hwpxText,
  xlsx: xlsxText,
  xlsm: xlsxText,
  pptx: pptxText,
  txt: plainText,
  md: plainText,
  markdown: plainText,
  csv: plainText,
  json: plainText,
};

const EXTENSION_BY_MIME = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.hancom.hwp": "hwp",
  "application/x-hwp": "hwp",
  "application/hwp+zip": "hwpx",
  "text/plain": "txt",
  "text/markdown": "md",
  "text/csv": "csv",
  "application/json": "json",
};

export const extensionOf = (name) => /\.([^./\\]+)$/.exec(String(name || ""))?.[1]?.toLowerCase() || "";

/** 읽을 수 있는 문서의 확장자. 이름으로 모르면 mime으로 짐작하고, 그래도 모르면 빈 글자. */
export const documentExtension = (name, mimeType) => {
  const extension = extensionOf(name);
  if (READERS[extension]) return extension;
  return extension ? "" : EXTENSION_BY_MIME[String(mimeType || "").toLowerCase()] || "";
};

/**
 * @param {Buffer|Uint8Array} body
 * @param {{ name?: string, mimeType?: string }} file
 * @returns {Promise<string>} 읽지 못하는 형식이면 빈 글자(안내 문장을 본문으로 저장하지 않는다)
 * @throws {import("./officeText.js").OfficeTextError} LOCKED·TOO_BIG·BROKEN
 */
export const documentText = async (body, { name, mimeType } = {}) => {
  const reader = READERS[documentExtension(name, mimeType)];
  if (!reader) return "";
  const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
  return String((await reader(buffer)) || "").trim();
};
