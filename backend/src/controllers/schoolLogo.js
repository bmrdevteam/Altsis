/**
 * 학교 로고 올리기와 지우기. 학교 관리 화면의 「로고」가 부른다.
 */
import { schoolLogoMulter } from "../_s3/schoolLogoMulter.js";
import { logger } from "../log/logger.js";
import { INVALID_FILE_TYPE, LIMIT_FILE_SIZE, FIELD_REQUIRED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { School } from "../models/index.js";
import { tryCommitUpload } from "../services/academyStorage.js";
import { deleteLogoFile } from "../services/schoolLogos.js";

const UPLOAD_ERRORS = { LIMIT_FILE_SIZE, INVALID_FILE_TYPE };

/** 로고를 바꾸고 전의 파일을 지운다. 학교가 없으면 null */
const saveLogo = async (academyId, schoolId, change) => {
  const before = await School(academyId).findByIdAndUpdate(schoolId, change).select("logo").lean();
  if (before) await deleteLogoFile(academyId, before.logo);
  return before;
};

/**
 * @memberof APIs.SchoolAPI
 * @function USchoolLogo API
 * @description 학교 로고 올리기 API
 *
 * @param {Object} req
 * @param {"PUT"} req.method
 * @param {"/schools/:_id/logo"} req.url
 * @param {Object} req.user - "admin"|"manager"
 * @param {formData} req.body - img: PNG·JPG·WebP, 2MB까지
 *
 * @param {Object} res
 * @param {string} res.logo - 로고 주소
 */
export const updateLogo = (req, res) =>
  schoolLogoMulter.single("img")(req, {}, async (uploadError) => {
    try {
      if (uploadError) {
        const message = UPLOAD_ERRORS[uploadError.code];
        if (message) return res.status(409).send({ message });
        throw uploadError;
      }
      if (!req.file) return res.status(400).send({ message: FIELD_REQUIRED("img") });

      const { academyId } = req.user;
      if (!(await tryCommitUpload(res, academyId, req.file))) return undefined;

      const logo = req.file.location;
      if (!(await saveLogo(academyId, req.params._id, { $set: { logo } }))) {
        await deleteLogoFile(academyId, logo);
        return res.status(404).send({ message: __NOT_FOUND("school") });
      }
      return res.status(200).send({ logo });
    } catch (err) {
      logger.error(err.message);
      return fail(res, 500, "serverError");
    }
  });

/**
 * @memberof APIs.SchoolAPI
 * @function DSchoolLogo API
 * @description 학교 로고 지우기 API
 *
 * @param {Object} req
 * @param {"DELETE"} req.method
 * @param {"/schools/:_id/logo"} req.url
 * @param {Object} req.user - "admin"|"manager"
 */
export const removeLogo = async (req, res) => {
  try {
    if (!(await saveLogo(req.user.academyId, req.params._id, { $unset: { logo: 1 } }))) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }
    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
