import multer from "multer";
import { FIELD_INVALID } from "../messages/index.js";
import {
  MAX_FILE_BYTES,
  MAX_ZIP_BYTES,
  isAllowedFilePath,
  normalizeSitePath,
} from "../services/sitePath.js";

/**
 * Receive a single site asset into memory (at most MAX_FILE_BYTES). The key is the public path,
 * so nothing is stored until services/siteWrites.js has checked the limits. Expects:
 * - req.params.academyId
 * - multipart field `path` (relative path under site/)
 * - multipart field `file`
 */
export const siteMulter = multer({
  limits: {
    files: 1,
    fileSize: MAX_FILE_BYTES,
  },
  storage: multer.memoryStorage(),
  fileFilter: async (req, file, cb) => {
    try {
      file.originalname = Buffer.from(file.originalname, "latin1").toString(
        "utf8"
      );

      // Prefer query (reliable with multipart); body.path if field precedes file
      const rawPath = req.query?.path || req.body?.path || file.originalname;
      const relativePath = normalizeSitePath(rawPath);
      if (!relativePath || !isAllowedFilePath(relativePath)) {
        const err = new Error(FIELD_INVALID("path"));
        err.code = "INVALID_FILE_TYPE";
        return cb(err);
      }

      req.tmp = { relativePath };
      return cb(null, true);
    } catch (e) {
      const err = new Error(FIELD_INVALID("file"));
      err.code = "INVALID_FILE_TYPE";
      return cb(err);
    }
  },
});

/** Memory storage for zip import (parsed server-side). */
export const siteZipMulter = multer({
  limits: {
    files: 1,
    fileSize: MAX_ZIP_BYTES,
  },
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const name = Buffer.from(file.originalname, "latin1")
      .toString("utf8")
      .toLowerCase();
    const ok =
      file.mimetype === "application/zip" ||
      file.mimetype === "application/x-zip-compressed" ||
      file.mimetype === "application/octet-stream" ||
      name.endsWith(".zip");
    if (!ok) {
      const err = new Error(FIELD_INVALID("file"));
      err.code = "INVALID_FILE_TYPE";
      return cb(err);
    }
    file.originalname = Buffer.from(file.originalname, "latin1").toString(
      "utf8"
    );
    return cb(null, true);
  },
});
