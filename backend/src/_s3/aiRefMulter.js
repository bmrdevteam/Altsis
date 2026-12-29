import multer from "multer";
import multerS3 from "multer-s3";
import { FIELD_INVALID } from "../messages/index.js";
import { documentExtension } from "../utils/documentText.js";
import { fileBucket, fileS3 } from "./fileBucket.js";

const getRandomString = () => {
  const chars =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let res = "";
  for (var i = 0; i < 12; i++) {
    const randomNumber = Math.floor(Math.random() * chars.length);
    res += chars[randomNumber];
  }
  return res;
};

const getDateString = () => {
  const now = new Date();
  return now.getTime().toString();
};

const makeAiRefMulter = (keyPrefix) =>
  multer({
    limits: {
      files: 1,
      fileSize: 10 * 1024 * 1024, // 10MB max
    },
    storage: multerS3({
      s3: fileS3,
      bucket: fileBucket,
      acl: "private",
      contentType: multerS3.AUTO_CONTENT_TYPE,
      key: function (req, file, cb) {
        cb(null, req.tmp.key);
      },
    }),
    fileFilter: async (req, file, cb) => {
      file.originalname = Buffer.from(file.originalname, "latin1").toString(
        "utf8"
      );

      // 브라우저가 주는 mime은 자주 비거나 틀리다(.hwp, .md). 글을 읽을 수 있는 확장자인지로 본다.
      const extension = documentExtension(file.originalname, file.mimetype);
      if (!extension) {
        const err = new Error(FIELD_INVALID("file"));
        err.code = "INVALID_FILE_TYPE";
        return cb(err);
      }

      req.tmp = {
        key: `${req.user.academyId}/${keyPrefix}/${
          getDateString() + "_" + getRandomString()
        }.${extension}`,
      };

      cb(null, true);
    },
  });

/**
 * @description Upload AI reference file as "{bucket}/{academyId}/ai-ref/{seasonId}/{timestamp}_{randomString}.{ext}"
 * @param {string} seasonId - Season ID to include in file path
 */
export const aiRefMulter = (seasonId) =>
  makeAiRefMulter(`ai-ref/${seasonId}`);

/**
 * @description Upload school AI library file as "{bucket}/{academyId}/ai-library/{schoolId}/..."
 * @param {string} schoolId
 */
export const schoolAiLibraryMulter = (schoolId) =>
  makeAiRefMulter(`ai-library/${schoolId}`);
