/**
 * 자료 드라이브 백업의 S3 파일.
 *
 *   {academyId}/backup-files/drive/{자료 키의 이름}   파일 내용. 여러 백업이 한 벌을 함께 쓴다
 *   {academyId}/backup-files/lists/{백업 이름}.json   그 백업에 든 폴더·파일·버전의 목록
 *
 * 자료의 S3 키는 내용이 바뀌면 새로 생기고 덮어쓰지 않으므로, 이름이 같으면 내용도 같다. 그래서 다시 백업할 때는 새 것만 복사한다.
 * `backup/`이 아닌 자리에 두는 까닭: 백업 화면이 그 안의 파일을 내려받게 해 준다. 목록에는 다른 사람의 파일 이름이 들어 있다.
 */
import { DRIVE_BACKUP_TITLE } from "../services/drive/limits.js";
import { fileBucket, fileS3 } from "./fileBucket.js";

const poolOf = (academyId) => `${academyId}/backup-files/drive/`;
const listsOf = (academyId) => `${academyId}/backup-files/lists/`;
const nameOf = (key) => key.slice(key.lastIndexOf("/") + 1);

const listKeyOf = (academyId, title) => {
  if (!DRIVE_BACKUP_TITLE.test(title)) throw new Error("backup title invalid");
  return `${listsOf(academyId)}${title}.json`;
};

/** 자료 파일의 백업 자리 */
export const backupKeyOf = (academyId, key) => `${poolOf(academyId)}${nameOf(key)}`;

const listUnder = async (prefix) => {
  const found = new Map();
  let ContinuationToken;
  do {
    const page = await fileS3.listObjectsV2({ Bucket: fileBucket, Prefix: prefix, ContinuationToken }).promise();
    for (const { Key, LastModified } of page.Contents ?? []) found.set(Key, new Date(LastModified));
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return found;
};

/** 백업해 둔 파일. @returns {Promise<Map<string, Date>>} 키 → 복사한 때 */
export const listBackupFiles = (academyId) => listUnder(poolOf(academyId));

/** 지금 자료의 파일. */
export const listDriveFiles = (academyId) => listUnder(`${academyId}/drive/`);

/** 목록이 있는 백업의 이름들 */
export const listBackupTitles = async (academyId) =>
  [...(await listUnder(listsOf(academyId))).keys()].map((key) => nameOf(key).replace(/\.json$/, ""));

/** @returns {Promise<boolean>} 원본이 이미 지워졌으면 false */
export const copyToBackup = async (academyId, key) => {
  try {
    await fileS3
      .copyObject({
        Bucket: fileBucket,
        CopySource: encodeURIComponent(`${fileBucket}/${key}`),
        Key: backupKeyOf(academyId, key),
        ACL: "private",
      })
      .promise();
    return true;
  } catch (err) {
    if (err?.statusCode === 404) return false;
    throw err;
  }
};

/** @param {{ files: number, bytes: number }} summary 목록을 열지 않고 읽을 숫자 */
export const writeBackupList = async (academyId, title, list, summary) => {
  await fileS3
    .upload({
      Bucket: fileBucket,
      Key: listKeyOf(academyId, title),
      Body: JSON.stringify(list),
      ACL: "private",
      ContentType: "application/json",
      Metadata: { files: String(summary.files), bytes: String(summary.bytes) },
    })
    .promise();
};

const orNull = async (work) => {
  try {
    return await work();
  } catch (err) {
    if (err?.statusCode === 404) return null;
    throw err;
  }
};

/** @returns {Promise<{ items: Object[], versions: Object[] }|null>} 없으면 null */
export const readBackupList = (academyId, title) =>
  orNull(async () => {
    const { Body } = await fileS3.getObject({ Bucket: fileBucket, Key: listKeyOf(academyId, title) }).promise();
    return JSON.parse(Body.toString("utf8"));
  });

/** @returns {Promise<{ files: number, bytes: number }|null>} */
export const readBackupSummary = (academyId, title) =>
  orNull(async () => {
    const { Metadata } = await fileS3.headObject({ Bucket: fileBucket, Key: listKeyOf(academyId, title) }).promise();
    return { files: Number(Metadata.files), bytes: Number(Metadata.bytes) };
  });

export const deleteBackupList = async (academyId, title) => {
  await fileS3.deleteObject({ Bucket: fileBucket, Key: listKeyOf(academyId, title) }).promise();
};
