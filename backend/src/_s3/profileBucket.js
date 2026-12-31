import aws from "aws-sdk";
import { awsAuth } from "./awsAuth.js";

export const profileS3 = new aws.S3({
  ...awsAuth(process.env["s3_accessKeyId"], process.env["s3_secretAccessKey"]),
  region: process.env["s3_region"].trim(),
});

export const profileBucket = process.env["s3_bucket"].trim();
