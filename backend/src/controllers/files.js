/**
 * FileAPI namespace
 * @namespace APIs.FileAPI
 */
import _ from "lodash";
import { School, Registration, Archive } from "../models/index.js";
import { archiveMulter } from "../_s3/archiveMulter.js";
import { formMulter, isFormFileKey } from "../_s3/formMulter.js";
import { signUrl, signUrlForView } from "../_s3/fileBucket.js";
import { tryCommitUpload } from "../services/academyStorage.js";
import { archiveSectionHasFileKey, isArchiveFileKey } from "../services/archiveFileKey.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { archiveTeacherAccess, managerCanUseArchive, parentCanViewArchive, studentCanViewArchive } from "../utils/archiveAccessLevels.js";
import {
  FIELD_INVALID,
  FIELD_REQUIRED,
  INVALID_FILE_TYPE,
  LIMIT_FILE_SIZE,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";
import { isParentAccount } from "../services/parentAccess.js";

/**
 * @memberof APIs.FileAPI
 * @function *common
 *
 * @param {Object} req
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 404    | FILE_NOT_FOUND | if file is not found  |
 */

/**
 * @memberof APIs.FileAPI
 * @function CUploadFileArchive API
 * @description 아카이브 파일 업로드 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"POST"} req.method
 * @param {"/files/archive"} req.url
 *
 * @param {Object} req.user
 *
 * @param {FormData} req.body
 *
 * @param {Object} res
 * @param {string} res.originalName - file original name
 * @param {string} res.key - file key
 * @param {string} res.url - file url
 * @param {string} res.preSignedUrl - file preSignedUrl
 * @param {Date} res.expiryDate - expiryDate of file preSignedUrl
 *
 */
export const uploadArchive = async (req, res) => {
  archiveMulter.single("file")(req, {}, async (err) => {
    if (err) {
      switch (err.code) {
        case "LIMIT_FILE_SIZE":
          return res.status(409).send({ message: LIMIT_FILE_SIZE });
        case "INVALID_FILE_TYPE":
          return res.status(409).send({ message: INVALID_FILE_TYPE });
        default:
          return res.status(500).send({ message: err.code });
      }
    }

    try {
      if (
        !(await tryCommitUpload(res, req.user.academyId, req.file))
      ) {
        return;
      }
      const { preSignedUrl, expiryDate } = signUrl(
        req.tmp.key,
        req.file.originalname
      );

      return res.status(200).send({
        originalName: req.file.originalname,
        type: req.file.mimetype,
        key: req.tmp.key,
        url: req.file.location,
        preSignedUrl,
        expiryDate,
      });
    } catch (err) {
      logger.error(err.message);
      return fail(res, 500, "serverError");
    }
  });
};

/**
 * @memberof APIs.FileAPI
 * @function RSignedUrlArchive API
 * @description 서명된 아카이브 파일 주소 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/files/archive/signed"} req.url
 *
 * @param {Object} req.query
 * @param {string} req.query.key - file key
 * @param {string} req.query.archive - ObjectId of archive
 * @param {string} req.query.label - archive[i].label
 * @param {string} req.query.fieldLabel - archive[i].fields[j].label
 * @param {string} req.query.fileName- fileName
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {string} res.preSignedUrl - file preSignedUrl
 * @param {Date} res.expiryDate - expiryDate of file preSignedUrl
 *
 */
export const signArchive = async (req, res) => {
  try {
    for (let field of ["key", "archive", "label", "fieldLabel", "fileName"]) {
      if (!(field in req.query)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    // 기록에 저장된 키라도 이 학원의 기록 파일만 연다(#2783)
    if (!isArchiveFileKey(req.user.academyId, req.query.key)) {
      return res.status(400).send({ message: FIELD_INVALID("key") });
    }

    /* find archive */
    const archive = await Archive(req.user.academyId).findById(
      req.query.archive
    );
    if (!archive) {
      return res.status(404).send({ message: __NOT_FOUND("archive") });
    }

    if (
      !archiveSectionHasFileKey(
        archive.data,
        req.query.label,
        req.query.fieldLabel,
        req.query.key
      )
    ) {
      return res.status(404).send({ message: __NOT_FOUND("archive") });
    }

    /* find school & check permission */
    const school = await School(req.user.academyId)
      .findById(archive.school)
      .lean();
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const formItem = _.find(
      school.formArchive,
      (form) => form.label === req.query.label
    );

    if (!formItem) {
      return res.status(404).send({ message: __NOT_FOUND("formItem") });
    }

    const formItemField = _.find(
      formItem.fields,
      (field) => field.label === req.query.fieldLabel
    );
    if (!formItemField) {
      return res.status(404).send({ message: __NOT_FOUND("formItemField") });
    }

    /* 보기 권한 값의 뜻은 utils/archiveAccessLevels.js 한 곳에서 읽는다(교사 「보기만」 포함) */
    const teacherScope = archiveTeacherAccess(formItem).scope;

    /* manager with authManager permission can access */
    if (isSchoolManager(req.user, archive.school) && managerCanUseArchive(formItem)) {
      /* manager: allowed */
    } else if (archive.user.equals(req.user._id)) {
      /* student viewing own data */
      if (!studentCanViewArchive(formItem)) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
    } else if (
      parentCanViewArchive(formItem) &&
      (await Registration(req.user.academyId).exists({
        school: archive.school,
        user: archive.user,
        "parents.user": req.user._id,
      }))
    ) {
      /* parent viewing child's data */
    } else {
      /* teacher viewing student data */
      if (teacherScope === "all") {
        const registrationTeacher = await Registration(
          req.user.academyId
        ).findOne({
          school: archive.school,
          user: req.user._id,
          role: "teacher",
        });
        if (!registrationTeacher) {
          return res.status(403).send({ message: PERMISSION_DENIED });
        }
      } else if (teacherScope === "mine" && !isParentAccount(req.user)) {
        const registrationStudent = await Registration(req.user.academyId)
          .findOne({
            school: archive.school,
            user: archive.user,
            $or: [{ teacher: req.user._id }, { subTeacher: req.user._id }],
          })
          .lean();
        if (!registrationStudent) {
          return res.status(403).send({ message: PERMISSION_DENIED });
        }
      } else {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
    }

    /* view면 내려받지 않고 화면 안에서 여는 주소 */
    const { preSignedUrl, expiryDate } = req.query.view
      ? { preSignedUrl: signUrlForView(req.query.key, 60) }
      : signUrl(req.query.key, req.query.fileName, 60);

    return res.status(200).send({
      preSignedUrl,
      expiryDate,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.FileAPI
 * @function CUploadFileForm API
 * @description 양식 첨부 파일 업로드 API
 * @version 2.0.0
 *
 * @param {Object} req
 * @param {"POST"} req.method
 * @param {"/files/form"} req.url
 * @param {Object} req.user
 * @param {FormData} req.body
 */
export const uploadFormFile = async (req, res) => {
  formMulter.single("file")(req, {}, async (err) => {
    if (err) {
      switch (err.code) {
        case "LIMIT_FILE_SIZE":
          return res.status(409).send({ message: LIMIT_FILE_SIZE });
        case "INVALID_FILE_TYPE":
          return res.status(409).send({ message: INVALID_FILE_TYPE });
        default:
          return res.status(500).send({ message: err.code });
      }
    }

    try {
      if (
        !(await tryCommitUpload(res, req.user.academyId, req.file))
      ) {
        return;
      }
      const { preSignedUrl, expiryDate } = signUrl(
        req.tmp.key,
        req.file.originalname
      );

      return res.status(200).send({
        originalName: req.file.originalname,
        type: req.file.mimetype,
        mimeType: req.file.mimetype,
        size: req.file.size,
        key: req.tmp.key,
        url: req.file.location,
        preSignedUrl,
        expiryDate,
      });
    } catch (err) {
      logger.error(err.message);
      return fail(res, 500, "serverError");
    }
  });
};

/**
 * @memberof APIs.FileAPI
 * @function RSignedUrlDocument API
 * @description 서명된 문서 파일 주소 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/files/document/signed"} req.url
 *
 * @param {Object} req.query
 * @param {string} req.query.key - file key
 * @param {string} req.query.fileName- fileName
 * @param {string} [req.query.view] - "true"이면 인라인 열람용 URL
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {string} res.preSignedUrl - file preSignedUrl
 * @param {Date} res.expiryDate - expiryDate of file preSignedUrl
 *
 */
export const signDocument = async (req, res) => {
  try {
    for (let field of ["key", "fileName"]) {
      if (!(field in req.query)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const key = String(req.query.key);
    const academyPrefix = `${req.user.academyId}/`;
    if (!key.startsWith(academyPrefix) || key.includes("..")) {
      return res.status(400).send({ message: FIELD_INVALID("key") });
    }

    // 이 주소는 양식 첨부(forms/)만 내준다. 채팅·설문·웹앱·Alter·기록·백업 파일은 각자의 경로에서
    // 권한을 확인한 뒤에만 연다. 막을 곳을 하나씩 적던 방식은 새 저장 경로가 생길 때마다 샜다.
    if (!isFormFileKey(key)) {
      return res.status(400).send({ message: FIELD_INVALID("key") });
    }

    const forView =
      req.query.view === "true" ||
      req.query.view === true ||
      req.query.view === "1";

    if (forView) {
      const preSignedUrl = signUrlForView(key, 300);
      return res.status(200).send({ preSignedUrl });
    }

    const { preSignedUrl, expiryDate } = signUrl(
      key,
      req.query.fileName,
      60
    );

    return res.status(200).send({
      preSignedUrl,
      expiryDate,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.FileAPI
 * @function RSignedUrlBackup API
 * @description 서명된 백업 파일 주소 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/files/backup/signed"} req.url
 *
 * @param {Object} req.query
 * @param {string} req.query.key - file key
 * @param {string} req.query.fileName- fileName
 *
 * @param {Object} req.user - owner || admin
 *
 * @param {Object} res
 * @param {string} res.preSignedUrl - file preSignedUrl
 * @param {Date} res.expiryDate - expiryDate of file preSignedUrl
 *
 */
export const signBackup = async (req, res) => {
  try {
    for (let field of ["key", "fileName"]) {
      if (!(field in req.query)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const key = String(req.query.key);
    const keys = key.split("/");
    if (keys[1] !== "backup" || key.includes("..")) {
      return res.status(400).send({ message: FIELD_INVALID("key") });
    }
    if (
      req.user.auth !== "owner" &&
      keys[0] !== String(req.user.academyId)
    ) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const { preSignedUrl, expiryDate } = signUrl(
      key,
      req.query.fileName,
      60
    );

    return res.status(200).send({
      preSignedUrl,
      expiryDate,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
