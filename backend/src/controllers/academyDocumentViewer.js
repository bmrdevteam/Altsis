import { Academy } from "../models/index.js";
import { logger } from "../log/logger.js";
import { __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyLegacyDocumentViewer API
 * @description 게시글·양식 안내문을 예전 보기로 그릴지 정한다 (owner).
 * 새 보기(편집기와 같은 읽기 전용 화면)에 문제가 있을 때 바로 되돌리는 스위치다.
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/legacy-document-viewer"} req.url
 * @param {boolean} [req.body.legacyDocumentViewer] - 없으면 지금 값을 뒤집는다
 * @returns {{ academy: TAcademy }}
 */
export const updateLegacyDocumentViewer = async (req, res) => {
  try {
    const academy = await Academy.findOne({ academyId: req.params.academyId });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    const next = req.body?.legacyDocumentViewer;
    academy.legacyDocumentViewer =
      typeof next === "boolean" ? next : !academy.legacyDocumentViewer;
    await academy.save();

    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
