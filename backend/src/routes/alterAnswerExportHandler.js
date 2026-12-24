/**
 * Alter 답 내려받기(Word·엑셀). POST /api/ai/alter/answer-export { content, format, title? }
 * 화면에 보인 답 글을 그대로 받아 파일로 바꿔 돌려준다. 저장도 모델 호출도 하지 않는 변환이라
 * 로그인과 학원 Alter 게이트(ai.js)만 본다. 바꾸는 규칙은 services/markdownExport 한 곳이다.
 */
import { logger } from "../log/logger.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import { dayKey } from "../utils/schoolTime.js";
import { EXPORT_FORMATS, MAX_EXPORT_CHARS, exportMarkdown } from "../services/markdownExport/index.js";

/** 파일 이름의 오늘: 학교 시간대의 날짜. */
const todayName = (zone) => `Alter 답 ${dayKey(new Date(), zone)}`;

/** RFC 6266: 옛 브라우저용 ASCII 이름과 UTF-8 이름을 함께 준다. */
export const contentDisposition = (filename) => {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
};

export const exportAlterAnswer = async (req, res) => {
  const { content, format, title } = req.body || {};
  if (!Object.prototype.hasOwnProperty.call(EXPORT_FORMATS, format)) {
    return res.status(400).send({ code: "INVALID_INPUT", message: "내려받을 파일 형식을 고르세요(docx, xlsx)." });
  }
  if (typeof content !== "string" || !content.trim()) {
    return res.status(400).send({ code: "INVALID_INPUT", message: "내려받을 답 내용이 없어요." });
  }
  if (content.length > MAX_EXPORT_CHARS) {
    return res.status(400).send({ code: "INVALID_INPUT", message: "답이 너무 길어 파일로 바꾸지 못했어요." });
  }
  try {
    const file = exportMarkdown({
      content,
      format,
      title: typeof title === "string" ? title.slice(0, 200) : "",
      fallbackName: todayName(req.user?.academyId ? await requestTimeZone(req) : undefined),
    });
    res.setHeader("Content-Type", file.mime);
    res.setHeader("Content-Disposition", contentDisposition(file.filename));
    res.setHeader("Cache-Control", "no-store");
    // 화면이 다른 주소(서버 URL)에서 받으므로 파일 이름 머리글을 읽을 수 있게 이 응답에만 연다.
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    return res.status(200).send(file.buffer);
  } catch (err) {
    logger.error(`[alter answer export] ${err?.message || err}`);
    return res.status(500).send({ code: "EXPORT_FAILED", message: "파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요." });
  }
};
