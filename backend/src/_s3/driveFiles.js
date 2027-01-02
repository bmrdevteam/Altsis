/**
 * 자료 드라이브의 S3 파일. 키는 `{academyId}/drive/{무작위}.{확장자}`이고 사용자가 준 이름을 넣지 않는다.
 * 형식(Content-Type)은 브라우저가 보낸 값을 믿지 않고 확장자로 정한다. 표에 없는 것은 브라우저가 열지 않는 형식으로 둔다.
 */
import { randomUUID } from "crypto";
import { fileBucket, fileS3, signUrl, signUrlForView } from "./fileBucket.js";

/** S3 deleteObjects가 한 번에 받는 수 */
const DELETE_BATCH = 1000;
const URL_SECONDS = 300;

/** 화면에서 바로 여는 형식. svg는 스크립트를 담을 수 있어 넣지 않는다. */
const VIEWABLE = Object.freeze({
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
  markdown: "text/plain; charset=utf-8",
  json: "text/plain; charset=utf-8",
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  mp4: "video/mp4",
  webm: "video/webm",
});
const contentTypeOf = (ext) => (Object.hasOwn(VIEWABLE, ext) ? VIEWABLE[ext] : "application/octet-stream");

export const isViewable = (ext) => Object.hasOwn(VIEWABLE, ext);

export const newDriveKey = (academyId, ext) => `${academyId}/drive/${randomUUID()}${ext ? `.${ext}` : ""}`;

/** 요청 본문을 그대로 흘려보낸다. 보내던 쪽이 끊으면 거절된다(aws-sdk가 스트림의 error를 듣는다). */
export const putDriveFile = async ({ key, ext, body }) => {
  await fileS3
    .upload({ Bucket: fileBucket, Key: key, Body: body, ACL: "private", ContentType: contentTypeOf(ext) })
    .promise();
};

/** 같은 버킷의 다른 파일을 새 키로 복사한다. */
export const copyToDrive = async ({ from, key, ext }) => {
  await fileS3
    .copyObject({
      Bucket: fileBucket,
      CopySource: encodeURIComponent(`${fileBucket}/${from}`),
      Key: key,
      ACL: "private",
      MetadataDirective: "REPLACE",
      ContentType: contentTypeOf(ext),
    })
    .promise();
};

/** 파일 내용을 흘려 읽는다. 없는 키면 스트림이 error를 낸다. */
export const driveFileStream = (key) => fileS3.getObject({ Bucket: fileBucket, Key: key }).createReadStream();

/** 파일 내용을 통째로. 크기를 먼저 확인한 것에만 쓴다. */
export const readDriveFile = async (key) => (await fileS3.getObject({ Bucket: fileBucket, Key: key }).promise()).Body;

/** 파일의 크기. 없으면 null. */
export const storedSize = async (key) => {
  try {
    const { ContentLength } = await fileS3.headObject({ Bucket: fileBucket, Key: key }).promise();
    return ContentLength;
  } catch (err) {
    if (err?.statusCode === 404) return null;
    throw err;
  }
};

/** 여러 파일을 지운다. 이미 없는 키는 지운 것으로 친다. 하나라도 남으면 오류. */
export const deleteDriveFiles = async (keys) => {
  for (let at = 0; at < keys.length; at += DELETE_BATCH) {
    const Objects = keys.slice(at, at + DELETE_BATCH).map((Key) => ({ Key }));
    const { Errors } = await fileS3.deleteObjects({ Bucket: fileBucket, Delete: { Objects, Quiet: true } }).promise();
    if (Errors?.length) throw new Error(`drive files not deleted: ${Errors.length} (${Errors[0].Code})`);
  }
};

/** 잠깐 쓰는 주소. view면 브라우저에서 여는 주소이고, 열 수 없는 형식이면 null. */
export const driveFileUrl = ({ key, ext, name, view }) => {
  if (view) return isViewable(ext) ? signUrlForView(key, URL_SECONDS, contentTypeOf(ext)) : null;
  return signUrl(key, name, URL_SECONDS).preSignedUrl;
};
