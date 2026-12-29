/**
 * 기안문(docResponse) 본문에 박힌 base64 이미지(`data:image/...;base64,...`)를
 * 게시글 파일 저장소(S3 `{academyId}/posts/...`)로 올리고 본문을 보기 URL로 바꾼다.
 *
 * 대상
 *  - AltSheetRow.data[docResponse 필드] — 응답 본문
 *  - AltForm.fields[].content (docResponse·content 필드) — 응답 템플릿.
 *    템플릿의 base64 로고가 새 응답마다 복사되므로 템플릿도 함께 고친다.
 *
 * 서버 기동 시 자동 실행하지 않는다(S3 업로드·대용량 갱신). 수동 1회 실행용 CLI:
 *
 *   node src/migrations/inlineImagesToUploads.js \
 *     --uri mongodb://127.0.0.1:27017/bmr-db --academy bmr \
 *     --server-url https://next.altsis.org [--dry-run] [--allow-remote]
 *
 * - --dry-run: 업로드·쓰기 없이 건수/바이트만 보고한다. S3 자격 증명이 필요 없다.
 * - --uri 호스트가 localhost/127.0.0.1/::1 이 아니면 --allow-remote 없이는 거부한다.
 * - 멱등: 같은 이미지 내용 → 같은 S3 키(sha256)이고, 이미 있는 객체는 다시 올리지 않는다.
 *   바뀐 본문에는 base64가 남지 않아 재실행 시 대상이 0건이 된다.
 * - 갱신은 읽은 값과 지금 값이 같을 때만 쓴다(그 사이 사용자가 고친 문서는 건너뜀).
 * - 아카데미 저장 용량 사용량(storage usage)은 갱신하지 않는다. 보고된 업로드 바이트를 참고.
 */
import mongoose from "mongoose";
import {
  parseArgs,
  isLocalMongoUri,
  migrateInlineImages,
} from "../services/inlineImageMigration.js";

const createUploader = async ({ dryRun }) => {
  if (dryRun) return async () => {};
  const dotenv = await import("dotenv");
  dotenv.config();
  const { fileS3, fileBucket } = await import("../_s3/fileBucket.js");
  return async (key, { buffer, mime }) => {
    try {
      await fileS3.headObject({ Bucket: fileBucket, Key: key }).promise();
      return; // 이전 실행에서 이미 올림
    } catch (err) {
      if (err.code !== "NotFound" && err.statusCode !== 404) throw err;
    }
    await fileS3
      .putObject({
        Bucket: fileBucket,
        Key: key,
        Body: buffer,
        ContentType: mime,
        ACL: "private",
      })
      .promise();
  };
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  if (!args.uri || !args.academyId || !args.serverUrl) {
    throw new Error("--uri, --academy, --server-url 은 필수입니다.");
  }
  if (!isLocalMongoUri(args.uri) && !args.allowRemote) {
    throw new Error("로컬이 아닌 DB입니다. 정말 실행하려면 --allow-remote 를 붙이세요.");
  }
  const connection = await mongoose.createConnection(args.uri).asPromise();
  try {
    await migrateInlineImages({
      db: connection.db,
      academyId: args.academyId,
      serverUrl: args.serverUrl,
      dryRun: args.dryRun,
      upload: await createUploader(args),
    });
  } finally {
    await connection.close();
  }
};

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
