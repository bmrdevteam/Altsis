import _ from "lodash";
import aws from "aws-sdk";
import { fileS3Options } from "./fileS3Options.js";
import { parseISO, addSeconds } from "date-fns";

export { fileS3Options };

export const fileS3 = new aws.S3(fileS3Options());

const MAX_VIEW_URL = 2000;

/** https, or http only when it is the configured file-bucket endpoint. */
export const viewableFileUrl = (value, endpoint = process.env.s3_endpoint2) => {
  const url = String(value || "").trim();
  if (!url || url.length > MAX_VIEW_URL || /\s/.test(url)) return "";
  if (/^https:\/\/\S+$/i.test(url)) return url;
  if (!/^http:\/\/\S+$/i.test(url)) return "";
  const base = String(endpoint || "").trim();
  if (!base) return "";
  try {
    const signed = new URL(url);
    const local = new URL(base);
    if (signed.protocol !== "http:" || local.protocol !== "http:") return "";
    if (signed.host !== local.host) return "";
    return url;
  } catch (_) {
    return "";
  }
};

export const fileBucket = process.env["s3_bucket2"].trim();

const signedUrlExpireSeconds = 60 * 5;

export const signUrl = (key, filename, seconds = signedUrlExpireSeconds) => {
  const preSignedUrl = fileS3.getSignedUrl("getObject", {
    Bucket: fileBucket,
    Key: key,
    Expires: seconds,
    ResponseContentDisposition: `attachment; filename ="${encodeURI(
      filename
    )}"`,
    // ContentType: "image/*",
  });

  const params = new URL(preSignedUrl).searchParams;
  const creationDate = parseISO(params.get("X-Amz-Date"));
  const expiresInSecs = Number(params.get("X-Amz-Expires"));
  const expiryDate = addSeconds(creationDate, expiresInSecs);

  return { preSignedUrl, expiryDate };
};

/**
 * Sign URL for inline viewing (without forced download)
 * @param {string} [contentType] 저장된 형식 대신 답할 형식(올릴 때 형식을 알 수 없던 파일)
 */
export const signUrlForView = (key, seconds = signedUrlExpireSeconds, contentType) => {
  const preSignedUrl = fileS3.getSignedUrl("getObject", {
    Bucket: fileBucket,
    Key: key,
    Expires: seconds,
    ...(contentType ? { ResponseContentType: contentType } : {}),
  });

  return preSignedUrl;
};
