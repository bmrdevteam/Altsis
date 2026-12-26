/** documentText.js가 띄우는 일꾼. 파일 하나를 읽어 글이나 오류 코드를 보내고 끝난다. 표의 줄과 칸을 지킨다. */
import { parentPort, workerData } from "node:worker_threads";
import { pdfText } from "./pdfText.js";
import { docxHtml } from "./docxHtml.js";
import { docxText, hwpText, hwpxText, pptxText, xlsxText } from "./officeText.js";

/** 확장자가 아니라 할 일: 워드 파일을 HTML로 */
const DOCX_HTML = "docx-html";
const READERS = { pdf: pdfText, docx: docxText, hwp: hwpText, hwpx: hwpxText, xlsx: xlsxText, xlsm: xlsxText, pptx: pptxText, [DOCX_HTML]: docxHtml };

try {
  parentPort.postMessage({ text: await READERS[workerData.extension](Buffer.from(workerData.bytes)) });
} catch (err) {
  parentPort.postMessage({ code: ["LOCKED", "TOO_BIG"].includes(err?.code) ? err.code : "BROKEN" });
}
