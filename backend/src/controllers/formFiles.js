import { sendFileBody } from "../_s3/sendFileBody.js";
import { FIELD_INVALID } from "../messages/index.js";
import { isAcademyFileKey } from "../utils/academyFileKey.js";

/**
 * @memberof APIs.FileAPI
 * @function RDocumentBody API
 * @description 양식 첨부의 내용 조회 API. 화면이 내용을 읽어 그리는 파일(시트)에 쓴다. 볼 수 있는 범위는 서명 주소(files.signDocument)와 같다.
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"GET"} req.method
 * @param {"/files/document/body"} req.url
 * @param {string} req.query.key - file key
 */
export const readDocument = async (req, res) => {
  const { key } = req.query;
  if (!isAcademyFileKey(req.user.academyId, "forms", key)) {
    return res.status(400).send({ message: FIELD_INVALID("key") });
  }
  return sendFileBody(res, key);
};
