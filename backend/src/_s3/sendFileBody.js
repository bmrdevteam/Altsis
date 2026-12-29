import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";
import { fileBucket, fileS3 } from "./fileBucket.js";

/** 파일의 내용. 읽지 못하면 오류 응답을 보내고 null을 준다. */
export const readFileBody = async (res, key) => {
  try {
    const { Body } = await fileS3.getObject({ Bucket: fileBucket, Key: key }).promise();
    return Body;
  } catch (err) {
    if (err.code === "NoSuchKey") fail(res, 404, "fileNotFound");
    else {
      logger.error(err.message);
      fail(res, 500, "serverError");
    }
    return null;
  }
};

/**
 * 파일의 내용을 응답으로 그대로 보낸다. 화면이 내용을 읽어야 하는 파일(시트)에 쓴다
 * — 서명 주소는 다른 도메인이라 화면이 내용을 읽지 못한다. 볼 권한은 부르는 쪽이 먼저 확인한다.
 */
export const sendFileBody = async (res, key) => {
  const body = await readFileBody(res, key);
  if (body === null) return undefined;
  res.set("Content-Type", "application/octet-stream");
  res.set("Content-Disposition", "attachment");
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Cache-Control", "private, no-store");
  return res.send(body);
};
