/**
 * 웹앱 파일 업로드의 공통 단계. 로그인한 업로드와 공개 링크 업로드가 같은 단계를 거친다.
 * 권한·한도 확인(assertCanUpload) → 받기(uploadSingle) → 저장 용량에 넣기(commitStorage) → 기록 저장(controllers/altApps.js).
 */
import { logger } from "../log/logger.js";
import { fileBucket, fileS3 } from "../_s3/fileBucket.js";
import { appMulter } from "../_s3/appMulter.js";
import { incrementStorageUsage, tryCommitUpload } from "../services/academyStorage.js";

/** 뒤 단계가 실패했을 때 올라간 파일을 지우고, 이미 넣은 저장 용량을 돌려준다. */
export async function deleteUploadedObject(req) {
  const key = req.file?.key || req.appUpload?.key;
  if (!key || !fileBucket) return;
  try {
    await fileS3.deleteObject({ Bucket: fileBucket, Key: key }).promise();
    if (req.appUploadBytes) await incrementStorageUsage(req.appUploadAcademyId, -req.appUploadBytes);
    req.appUploadBytes = 0;
  } catch (error) {
    logger.error(error?.message || "앱 업로드 정리 실패");
  }
}

/** 파일 하나를 S3에 받는다. 크기·형식 오류는 여기서 끝낸다. */
export const uploadSingle = (req, res, next) => {
  appMulter.single("file")(req, res, (error) => {
    if (!error) return next();
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).send({ message: error.message || "파일을 올리지 못했습니다." });
  });
};

/**
 * 올린 파일을 학원 저장 용량에 넣는다. 다른 업로드와 같은 규칙으로, 한도를 넘으면 파일을 지우고 여기서 끝낸다.
 * 예전에는 이 단계가 없어 공개 링크로도 용량 한도 밖에서 파일을 쌓을 수 있었다(2026-12-19 점검).
 * @param {(req: import("express").Request) => string} academyIdOf
 */
export const commitStorage = (academyIdOf) => async (req, res, next) => {
  if (!req.file) return next();
  try {
    req.file.key = req.file.key || req.appUpload?.key;
    const academyId = academyIdOf(req);
    if (!(await tryCommitUpload(res, academyId, req.file))) return undefined;
    req.appUploadAcademyId = academyId;
    req.appUploadBytes = req.file.size || 0;
    return next();
  } catch (error) {
    await deleteUploadedObject(req);
    return next(error);
  }
};
