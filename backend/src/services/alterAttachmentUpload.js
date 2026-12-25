/**
 * Alter·활동 챗봇이 공유하는 첨부 수신.
 * 권한 검사는 호출하는 쪽에서 끝낸 뒤 이 함수만 호출한다.
 * 오류 본문은 Alter 오류 계약({ code, message })을 따른다.
 */
import { logger } from "../log/logger.js";
import { ALTER_ERROR_CODES, toPublicAlterError } from "../alter/core/errors.js";
import { alterMulter } from "../_s3/alterMulter.js";
import { fileBucket, fileS3 } from "../_s3/fileBucket.js";
import { tryCommitUpload } from "./academyStorage.js";
import { processAlterUpload } from "./alterAttachments.js";

const sendBadRequest = (res, code, message) =>
  res.status(400).send({ code, message });

export const receiveAlterAttachment = (req, res, seasonId) => {
  alterMulter(seasonId).single("file")(req, res, async (err) => {
    try {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return sendBadRequest(
            res,
            ALTER_ERROR_CODES.LIMIT_REACHED,
            "파일 크기는 10MB를 초과할 수 없습니다."
          );
        }
        if (err.code === "INVALID_FILE_TYPE") {
          return sendBadRequest(
            res,
            ALTER_ERROR_CODES.INVALID_INPUT,
            "지원하지 않는 파일입니다. 엑셀·한글·워드·파워포인트·PDF·글(txt/md/csv)·사진(png/jpg/webp)만 첨부할 수 있습니다."
          );
        }
        logger.error(err.message);
        return sendBadRequest(
          res,
          ALTER_ERROR_CODES.INVALID_INPUT,
          "파일 업로드에 실패했습니다."
        );
      }

      if (!req.file || !req.tmp?.key) {
        return sendBadRequest(
          res,
          ALTER_ERROR_CODES.INVALID_INPUT,
          "파일이 필요합니다."
        );
      }

      if (!(await tryCommitUpload(res, req.user.academyId, req.file))) {
        return;
      }

      const s3Object = await fileS3
        .getObject({ Bucket: fileBucket, Key: req.tmp.key })
        .promise();
      const buffer = Buffer.isBuffer(s3Object.Body)
        ? s3Object.Body
        : Buffer.from(s3Object.Body);

      const attachment = await processAlterUpload({
        buffer,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        fileKey: req.tmp.key,
        fileSize: req.file.size,
      });

      return res.status(200).send({ attachment });
    } catch (innerErr) {
      logger.error(innerErr.message);
      const pub = toPublicAlterError(innerErr);
      return res
        .status(pub.status)
        .send({ code: pub.code, message: pub.message });
    }
  });
};
