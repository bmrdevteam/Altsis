/**
 * Academy public site file helpers (S3 virtual FS under {academyId}/site/)
 */

import { deleteDriveFiles, storedSize } from "../_s3/driveFiles.js";
import { fileS3, fileBucket } from "../_s3/fileBucket.js";
import {
  FOLDER_MARKER,
  assertKeyInSite,
  contentTypeForPath,
  isAllowedFilePath,
  normalizeSitePath,
  relativeFromKey,
  siteRootPrefix,
  toS3Key,
} from "./sitePath.js";

export * from "./sitePath.js";

export async function listSiteDir(academyId, prefix = "") {
  const normalizedPrefix = normalizeSitePath(prefix, { allowEmpty: true });
  if (normalizedPrefix === null) {
    throw Object.assign(new Error("INVALID_PATH"), { code: "INVALID_PATH" });
  }

  const s3Prefix =
    normalizedPrefix === ""
      ? siteRootPrefix(academyId)
      : `${toS3Key(academyId, normalizedPrefix)}/`;

  const result = await fileS3
    .listObjectsV2({
      Bucket: fileBucket,
      Prefix: s3Prefix,
      Delimiter: "/",
    })
    .promise();

  const folders = (result.CommonPrefixes || [])
    .map((p) => {
      const rel = relativeFromKey(academyId, p.Prefix);
      if (!rel) return null;
      const name = rel.replace(/\/$/, "").split("/").pop();
      return {
        type: "folder",
        name,
        path: rel.replace(/\/$/, ""),
      };
    })
    .filter(Boolean);

  const files = (result.Contents || [])
    .map((obj) => {
      const rel = relativeFromKey(academyId, obj.Key);
      if (!rel) return null;
      const name = rel.split("/").pop();
      if (name === FOLDER_MARKER) return null;
      if (obj.Key === s3Prefix) return null;
      return {
        type: "file",
        name,
        path: rel,
        size: obj.Size || 0,
        lastModified: obj.LastModified,
      };
    })
    .filter(Boolean);

  folders.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  files.sort((a, b) => a.name.localeCompare(b.name, "ko"));

  return { prefix: normalizedPrefix, folders, files };
}

/** 사이트의 모든 파일: 경로 → 크기. 폴더 표시 파일은 뺀다. */
export async function siteFileSizes(academyId) {
  const sizes = new Map();
  let ContinuationToken;
  do {
    const result = await fileS3
      .listObjectsV2({
        Bucket: fileBucket,
        Prefix: siteRootPrefix(academyId),
        ContinuationToken,
      })
      .promise();
    for (const obj of result.Contents || []) {
      const rel = relativeFromKey(academyId, obj.Key);
      if (!rel || rel.split("/").pop() === FOLDER_MARKER) continue;
      sizes.set(rel, obj.Size || 0);
    }
    ContinuationToken = result.IsTruncated
      ? result.NextContinuationToken
      : undefined;
  } while (ContinuationToken);
  return sizes;
}

export async function mkdirSite(academyId, folderPath) {
  const normalized = normalizeSitePath(folderPath);
  if (!normalized) {
    throw Object.assign(new Error("INVALID_PATH"), { code: "INVALID_PATH" });
  }
  const key = toS3Key(academyId, `${normalized}/${FOLDER_MARKER}`);
  await fileS3
    .putObject({
      Bucket: fileBucket,
      Key: key,
      Body: "",
      ContentType: "application/octet-stream",
    })
    .promise();
  return { path: normalized };
}

export async function putSiteObject(academyId, relativePath, body, contentType) {
  const normalized = normalizeSitePath(relativePath);
  if (!normalized || !isAllowedFilePath(normalized)) {
    throw Object.assign(new Error("INVALID_PATH"), { code: "INVALID_PATH" });
  }
  const key = toS3Key(academyId, normalized);
  await fileS3
    .putObject({
      Bucket: fileBucket,
      Key: key,
      Body: body,
      ContentType: contentType || contentTypeForPath(normalized),
    })
    .promise();
  return { path: normalized, key };
}

export async function getSiteObject(academyId, relativePath) {
  const normalized = normalizeSitePath(relativePath);
  if (!normalized) {
    throw Object.assign(new Error("INVALID_PATH"), { code: "INVALID_PATH" });
  }
  const key = toS3Key(academyId, normalized);
  if (!assertKeyInSite(academyId, key)) {
    throw Object.assign(new Error("INVALID_PATH"), { code: "INVALID_PATH" });
  }
  const data = await fileS3
    .getObject({ Bucket: fileBucket, Key: key })
    .promise();
  return { key, data, path: normalized };
}

/** 이름을 바꾼다. 그 이름의 파일이 이미 있으면 덮어쓰지 않고 멈춘다. */
export async function moveSiteObject(academyId, fromPath, toPath) {
  const from = normalizeSitePath(fromPath);
  const to = normalizeSitePath(toPath);
  if (!from || !to || !isAllowedFilePath(to)) {
    throw Object.assign(new Error("INVALID_PATH"), { code: "INVALID_PATH" });
  }
  if (from === to) return { path: to };

  const fromKey = toS3Key(academyId, from);
  const toKey = toS3Key(academyId, to);
  if ((await storedSize(toKey)) !== null) {
    throw Object.assign(new Error("SITE_FILE_EXISTS"), { code: "SITE_FILE_EXISTS" });
  }

  await fileS3
    .copyObject({
      Bucket: fileBucket,
      CopySource: `${fileBucket}/${encodeURIComponent(fromKey).replace(/%2F/g, "/")}`,
      Key: toKey,
      ContentType: contentTypeForPath(to),
      MetadataDirective: "REPLACE",
    })
    .promise();

  await fileS3.deleteObject({ Bucket: fileBucket, Key: fromKey }).promise();

  return { path: to };
}

/** @returns {Promise<{ deleted: number, bytes: number }>} 지운 파일 수와 크기 합계 */
export async function deleteSitePath(
  academyId,
  relativePath,
  { recursive = false } = {}
) {
  const normalized = normalizeSitePath(relativePath, { allowEmpty: false });
  if (!normalized) {
    throw Object.assign(new Error("INVALID_PATH"), { code: "INVALID_PATH" });
  }

  if (recursive) {
    const prefix = `${toS3Key(academyId, normalized)}/`;
    const found = [];
    let ContinuationToken;
    do {
      const result = await fileS3
        .listObjectsV2({
          Bucket: fileBucket,
          Prefix: prefix,
          ContinuationToken,
        })
        .promise();
      found.push(...(result.Contents || []).filter((obj) => assertKeyInSite(academyId, obj.Key)));
      ContinuationToken = result.IsTruncated
        ? result.NextContinuationToken
        : undefined;
    } while (ContinuationToken);

    await deleteDriveFiles(found.map((obj) => obj.Key));
    return { deleted: found.length, bytes: found.reduce((sum, obj) => sum + (obj.Size || 0), 0) };
  }

  const key = toS3Key(academyId, normalized);
  if (!assertKeyInSite(academyId, key)) {
    throw Object.assign(new Error("INVALID_PATH"), { code: "INVALID_PATH" });
  }
  const bytes = (await storedSize(key)) || 0;
  await deleteDriveFiles([key]);
  return { deleted: 1, bytes };
}
