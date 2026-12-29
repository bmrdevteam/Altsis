import { fileS3Options } from "../_s3/fileS3Options.js";

const ACCESS = ["s3_accessKeyId2", "s3_secretAccessKey2", "s3_region"];
/** 예전에는 이 이름이 코드에 박혀 있었다. 값을 넣지 않은 서버의 기록이 끊기지 않게 기본값으로 남긴다. */
const DEFAULT_LOG_BUCKET = "altsis-logs";

/**
 * 배포 로그를 어디에 쌓는지. 버킷은 `s3_bucket3`, 접속 값은 파일 버킷과 같은 것을 쓴다
 * (MinIO 같은 다른 저장소를 쓰는 학교는 `s3_endpoint2`가 로그에도 적용된다).
 * 이 파일은 개발 서버에서도 읽히므로, 접속 값이 없으면 멈추지 않고 비워 둔다.
 */
export const s3LogTarget = (env = process.env) => ({
  bucket: String(env["s3_bucket3"] || "").trim() || DEFAULT_LOG_BUCKET,
  config: ACCESS.every((name) => env[name]) ? fileS3Options(env) : {},
});
