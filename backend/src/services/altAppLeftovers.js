/** 웹앱 파일 가운데 저장소에만 남은 것을 찾는다. 읽기만 한다(scripts/countLeftoverAppFiles.js). */
import { fileBucket, fileS3 } from "../_s3/fileBucket.js";

const SETTLED_MS = 60 * 60 * 1000;

/**
 * @param {string} academyId
 * @param {Set<string>} activeKeys 쓰고 있는 파일의 키
 * @returns {Promise<{ key: string, size: number }[]>}
 */
export async function listLeftoverAppFiles(academyId, activeKeys, now = Date.now()) {
  const found = [];
  let ContinuationToken;
  do {
    const page = await fileS3
      .listObjectsV2({ Bucket: fileBucket, Prefix: `${academyId}/apps/`, ContinuationToken })
      .promise();
    for (const { Key, Size, LastModified } of page.Contents || []) {
      const settled = now - new Date(LastModified).getTime() > SETTLED_MS;
      if (settled && !activeKeys.has(Key)) found.push({ key: Key, size: Size || 0 });
    }
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return found;
}
