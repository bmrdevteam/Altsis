import { Academy } from "../models/index.js";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyDriveEnabled API
 * @description 자료 드라이브(내 자료·보드 자료)를 학원에 여는 스위치 (owner). 꺼도 자료는 지우지 않는다.
 *
 * @param {"PUT"} req.method
 * @param {"/academies/:academyId/drive"} req.url
 * @param {boolean} req.body.driveEnabled
 * @returns {{ academy: TAcademy }}
 */
export const updateDriveEnabled = async (req, res) => {
  try {
    const next = req.body?.driveEnabled;
    if (typeof next !== "boolean") return res.status(400).send({ message: FIELD_INVALID("driveEnabled") });
    const academy = await Academy.findOneAndUpdate(
      { academyId: req.params.academyId },
      { $set: { driveEnabled: next } },
      { new: true }
    );
    if (!academy) return res.status(404).send({ message: __NOT_FOUND("academy") });
    return res.status(200).send({ academy });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
