/**
 * 고른 워드·한글 파일을 읽어 문서로 시작할 내용을 돌려준다. POST /api/files/document-read (multipart `file`)
 * 워드는 제목·목록·표·그림을 살린 { html }, 한글은 글자만 { text }. 파일은 저장하지 않는다.
 * 엑셀·파워포인트·HTML·글 파일은 화면이 직접 읽으므로 받지 않는다. 자료 드라이브에 둔 파일은 services/drive/text.js가 같은 함수로 읽는다.
 */
import multer from "multer";
import { logger } from "../log/logger.js";
import { bodyOf, fail, sentenceError } from "../messages/sentences.js";
import { documentHtml, documentText, extensionOf } from "../utils/documentText.js";
import { OfficeTextError } from "../utils/officeText.js";

const MAX_MB = 20;
const READERS = {
  docx: async (buffer) => ({ html: await documentHtml(buffer) }),
  hwp: async (buffer) => ({ text: await documentText(buffer, { name: "file.hwp" }) }),
  hwpx: async (buffer) => ({ text: await documentText(buffer, { name: "file.hwpx" }) }),
};
/** 파일을 풀지 못한 까닭(OfficeTextError.code). 여기 없으면 깨진 파일이다. */
const REASONS = { LOCKED: "extractLocked", TOO_BIG: "extractTooBig" };

const receive = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: MAX_MB * 1024 * 1024 } }).single("file");

const readFile = async (file) => {
  const read = file && READERS[extensionOf(file.originalname)];
  if (!read) throw sentenceError("documentUnreadable", undefined, { status: 400 });
  const content = await read(file.buffer);
  if (!Object.values(content)[0]?.trim()) throw sentenceError("documentUnreadable", undefined, { status: 400 });
  return content;
};

export const readDocumentFile = (req, res) =>
  receive(req, res, async (uploadError) => {
    if (uploadError?.code === "LIMIT_FILE_SIZE") return fail(res, 400, "fileTooLarge", { mb: MAX_MB });
    if (uploadError) return fail(res, 400, "documentUnreadable");
    try {
      return res.status(200).send(await readFile(req.file));
    } catch (err) {
      if (err instanceof OfficeTextError) return fail(res, 400, REASONS[err.code] ?? "documentUnreadable");
      if (err?.status) return res.status(err.status).send(bodyOf(err));
      logger.error(`[document read] ${err?.message || err}`);
      return fail(res, 500, "serverError");
    }
  });
