import multer from "multer";
import multerS3 from "multer-s3";
import { fileBucket, fileS3 } from "./fileBucket.js";
import { LIMITS } from "../services/altAppPolicy.js";

const imageTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"];
const allowed = new Set([...imageTypes, "application/pdf"]);

const randomString = () => Math.random().toString(36).slice(2, 14);
const extensionOf = (name) => String(name || "").split(".").pop()?.toLowerCase() || "";

export const isAllowedAppUpload = (mime, name) => {
  const type = String(mime || "").toLowerCase();
  if (allowed.has(type)) return true;
  const ext = extensionOf(name);
  return ["png", "jpg", "jpeg", "webp", "gif", "pdf"].includes(ext) &&
    ["", "application/octet-stream", "image/jpg"].includes(type);
};

export const appMulter = multer({
  limits: { files: 1, fileSize: LIMITS.fileBytes },
  storage: multerS3({
    s3: fileS3,
    bucket: fileBucket,
    acl: "private",
    contentType: (req, file, cb) => cb(null, file.mimetype || "application/octet-stream"),
    key: (req, file, cb) => cb(null, req.appUpload.key),
  }),
  fileFilter: (req, file, cb) => {
    file.originalname = Buffer.from(file.originalname, "latin1").toString("utf8");
    if (!isAllowedAppUpload(file.mimetype, file.originalname)) {
      const error = new Error("허용되지 않은 파일 형식입니다.");
      error.code = "INVALID_FILE_TYPE";
      return cb(error);
    }
    const academyId = req.user?.academyId || req.publicAcademyId;
    const formId = req.params.formId || req.publicFormId;
    if (!academyId || !formId) {
      const error = new Error("앱을 찾을 수 없습니다.");
      error.code = "NOT_FOUND";
      return cb(error);
    }
    const rawExt = extensionOf(file.originalname);
    const ext = /^[a-z0-9]{1,10}$/.test(rawExt) ? rawExt : "bin";
    req.appUpload = {
      key: `${academyId}/apps/${formId}/${Date.now()}_${randomString()}.${ext}`,
    };
    cb(null, true);
  },
});
