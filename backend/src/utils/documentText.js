/**
 * 올린 문서에서 글을 꺼내는 한 곳. Alter 대화 첨부, AI 라이브러리, 학기 참고 자료가 함께 쓴다.
 *
 * 전에는 라이브러리만 옛 방식(textExtractor)으로 읽어, PDF 표의 칸이 붙고 HWP는 이진 파일을 글자로 읽어 깨졌다.
 * 브라우저가 주는 mime은 자주 비거나 틀리므로(.hwp, .md) 확장자를 먼저 본다.
 */
import { Worker } from "node:worker_threads";
import { OfficeTextError, plainText } from "./officeText.js";

/** 바로 읽는 글 파일. 나머지는 일꾼 스레드(documentTextWorker.js)가 읽는다. */
const PLAIN = new Set(["txt", "md", "markdown", "csv", "json"]);
const PARSED = new Set(["pdf", "docx", "hwp", "hwpx", "xlsx", "xlsm", "pptx"]);

export const DOCUMENT_DEADLINE_MS = 30000;
const MEMORY_MB = 512;
const MAX_RUNNING = 2;
let running = 0;
const waiting = [];

const takeTurn = async () => {
  if (running >= MAX_RUNNING) await new Promise((resolve) => waiting.push(resolve));
  else running += 1;
};
/** 기다리는 파일이 있으면 자리를 그대로 넘긴다. */
const giveTurn = () => {
  const next = waiting.shift();
  if (next) next();
  else running -= 1;
};

/**
 * 남이 올린 파일을 푸는 일은 얼마나 걸릴지 모른다. 서버 본 스레드에서 읽으면 그동안 모든 요청이 멈추므로
 * 한 번 쓰고 버리는 일꾼 스레드에서 읽고, 시간이나 메모리를 넘기면 거기서 끊고 TOO_BIG으로 알린다.
 */
const readApart = async (extension, buffer, deadlineMs) => {
  await takeTurn();
  let worker = null;
  let timer = null;
  try {
    return await new Promise((resolve, reject) => {
      const stop = (code) => reject(new OfficeTextError(code));
      worker = new Worker(new URL("./documentTextWorker.js", import.meta.url), {
        workerData: { extension, bytes: new Uint8Array(buffer) },
        env: {},
        execArgv: [],
        resourceLimits: { maxOldGenerationSizeMb: MEMORY_MB },
      });
      timer = setTimeout(() => stop("TOO_BIG"), deadlineMs);
      worker.once("message", ({ text, code }) => (code ? stop(code) : resolve(text)));
      worker.once("error", (err) => stop(err?.code === "ERR_WORKER_OUT_OF_MEMORY" ? "TOO_BIG" : "BROKEN"));
      worker.once("exit", () => stop("BROKEN"));
    });
  } finally {
    clearTimeout(timer);
    worker?.terminate();
    giveTurn();
  }
};

/**
 * 워드 파일을 HTML로(제목·목록·표·그림을 지킨다). 결과는 남이 만든 글이므로 그대로 화면에 넣지 않는다.
 * @throws {import("./officeText.js").OfficeTextError}
 */
export const documentHtml = (buffer) => readApart("docx-html", buffer, DOCUMENT_DEADLINE_MS);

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
  if (PLAIN.has(extension) || PARSED.has(extension)) return extension;
  return extension ? "" : EXTENSION_BY_MIME[String(mimeType || "").toLowerCase()] || "";
};

/**
 * @param {Buffer|Uint8Array} body
 * @param {{ name?: string, mimeType?: string, deadlineMs?: number }} file
 * @returns {Promise<string>} 읽지 못하는 형식이면 빈 글자(안내 문장을 본문으로 저장하지 않는다)
 * @throws {import("./officeText.js").OfficeTextError} LOCKED·TOO_BIG·BROKEN
 */
export const documentText = async (body, { name, mimeType, deadlineMs = DOCUMENT_DEADLINE_MS } = {}) => {
  const extension = documentExtension(name, mimeType);
  if (!extension) return "";
  const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const text = PLAIN.has(extension) ? plainText(buffer) : await readApart(extension, buffer, deadlineMs);
  return String(text || "").trim();
};
