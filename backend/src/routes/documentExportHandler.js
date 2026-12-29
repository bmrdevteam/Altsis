/**
 * 글 에디터 문서 내려받기(Word). POST /api/files/document-export { blocks, title?, page? }
 * 에디터가 보낸 블록 목록을 확인해(services/markdownExport/documentBlocks.js) Word 파일로 돌려준다.
 * 저장도 모델 호출도 하지 않는 변환이라 로그인만 본다(Alter가 꺼진 학원에서도 쓴다).
 * 파일을 만드는 규칙은 Alter 답 내려받기와 같은 한 곳(services/markdownExport/docx.js)이다.
 */
import { logger } from "../log/logger.js";
import { EXPORT_FORMATS, fileBaseName, titleFromBlocks } from "../services/markdownExport/index.js";
import { blocksToDocx } from "../services/markdownExport/docx.js";
import { sanitizeDocumentBlocks, sanitizePage } from "../services/markdownExport/documentBlocks.js";
import { contentDisposition } from "./alterAnswerExportHandler.js";
import { sentence, withFamilyCode } from "../messages/sentences.js";

export const exportDocument = (req, res) => {
  const { blocks: input, title, page } = req.body || {};
  const blocks = sanitizeDocumentBlocks(input);
  if (!blocks) {
    return res.status(400).send(withFamilyCode("INVALID_INPUT", "docExportUnreadable"));
  }
  if (!blocks.length) {
    return res.status(400).send(withFamilyCode("INVALID_INPUT", "docExportEmpty"));
  }
  try {
    const docTitle = typeof title === "string" ? title.trim().slice(0, 200) : "";
    const buffer = blocksToDocx(blocks, { title: docTitle, page: sanitizePage(page) });
    const filename = `${fileBaseName(docTitle || titleFromBlocks(blocks), "문서")}.docx`;
    res.setHeader("Content-Type", EXPORT_FORMATS.docx.mime);
    res.setHeader("Content-Disposition", contentDisposition(filename));
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    return res.status(200).send(buffer);
  } catch (err) {
    logger.error(`[document export] ${err?.message || err}`);
    return res.status(500).send(sentence("exportFailed"));
  }
};
