import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";
import { fileBucket, fileS3 } from "./fileBucket.js";

/**
 * 파일의 내용을 응답으로 그대로 보낸다. 화면이 내용을 읽어야 하는 파일(시트)에 쓴다
 * — 서명 주소는 다른 도메인이라 화면이 내용을 읽지 못한다. 볼 권한은 부르는 쪽이 먼저 확인한다.
 */
export const sendFileBody = async (res, key) => {
  let data;
  try {
    data = await fileS3.getObject({ Bucket: fileBucket, Key: key }).promise();
  } catch (err) {
    if (err.code === "NoSuchKey") return fail(res, 404, "fileNotFound");
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
  res.set("Content-Type", "application/octet-stream");
  res.set("Content-Disposition", "attachment");
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Cache-Control", "private, no-store");
  return res.send(data.Body);
};
