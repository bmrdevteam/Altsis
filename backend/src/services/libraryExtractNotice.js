/**
 * AI 라이브러리에 올린 파일에서 글을 뽑은 뒤 알릴 것(뽑지 못함·너무 짧음·상한을 넘어 잘림).
 * 응답의 `extractWarning`(한국어 문장)은 전과 같고, 옆에 `extractNotice`({ message, code, params })를 싣는다
 * — 영어 화면이 code로 사전(common:srv)을 찾는다. 문장은 messages/sentences/more.js에 있다.
 * @param {{ extractedLength: number, contentLength: number, contentLimit: number, mimetype?: string }} input
 * @returns {{ extractWarning?: string, extractNotice?: { message: string, code: string, params?: object } }}
 */
import { sentence } from "../messages/sentences.js";

const SHORT_PDF_CHARS = 80;

export const libraryExtractNotice = ({ extractedLength, contentLength, contentLimit, mimetype }) => {
  let notice;
  if (!contentLength) notice = sentence("extractEmpty");
  else if (mimetype === "application/pdf" && contentLength < SHORT_PDF_CHARS) notice = sentence("extractShort");
  else if (extractedLength > contentLimit) notice = sentence("extractTruncated", { n: contentLimit });
  return notice ? { extractWarning: notice.message, extractNotice: notice } : {};
};
