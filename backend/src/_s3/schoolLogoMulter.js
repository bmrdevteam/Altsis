import multer from "multer";
import multerS3 from "multer-s3";
import mongoose from "mongoose";
import { FIELD_INVALID } from "../messages/index.js";
import { schoolLogoPrefix } from "../services/schoolLogos.js";
import { profileS3, profileBucket } from "./profileBucket.js";

/** 받는 형식과 저장할 확장자. SVG는 스크립트를 담을 수 있어 받지 않는다 */
const EXTENSIONS = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** 학교 로고. 화면이 작은 그림으로 줄여 보내므로(utils/logoImage.ts) 그대로 저장하고 그대로 보인다 */
export const schoolLogoMulter = multer({
  limits: { files: 1, fileSize: 2 * 1024 * 1024 },
  storage: multerS3({
    s3: profileS3,
    bucket: profileBucket,
    acl: "public-read",
    contentType: (req, file, cb) => cb(null, file.mimetype),
    key: (req, file, cb) =>
      cb(
        null,
        `${schoolLogoPrefix(req.user.academyId)}${req.params._id}/${mongoose.Types.ObjectId()}.${EXTENSIONS[file.mimetype]}`
      ),
  }),
  fileFilter: (req, file, cb) => {
    if (!Object.prototype.hasOwnProperty.call(EXTENSIONS, file.mimetype)) {
      const err = new Error(FIELD_INVALID("file"));
      err.code = "INVALID_FILE_TYPE";
      return cb(err);
    }
    return cb(null, true);
  },
});
