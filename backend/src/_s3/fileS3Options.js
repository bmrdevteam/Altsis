import { awsAuth } from "./awsAuth.js";

/**
 * File-bucket client options. With no `s3_endpoint2`, this is the AWS default:
 * region, keys (or the server's IAM role when the keys are empty), and signature v4 only. A set endpoint (MinIO and other
 * S3-compatible stores) also uses path-style URLs unless
 * `s3_forcePathStyle2` is `false` or `0`.
 */
export const fileS3Options = (env = process.env) => {
  const options = {
    ...awsAuth(env["s3_accessKeyId2"], env["s3_secretAccessKey2"]),
    region: env["s3_region"].trim(),
    signatureVersion: "v4",
  };
  const endpoint = typeof env["s3_endpoint2"] === "string" ? env["s3_endpoint2"].trim() : "";
  if (!endpoint) return options;
  const pathStyle = String(env["s3_forcePathStyle2"] ?? "").trim().toLowerCase();
  options.endpoint = endpoint;
  options.s3ForcePathStyle = !(pathStyle === "false" || pathStyle === "0");
  return options;
};
