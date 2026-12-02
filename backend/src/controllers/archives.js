/**
 * ArchiveAPI namespace
 * @namespace APIs.ArchiveAPI
 * @see TArchive in {@link Models.Archive}
 */

import { logger } from "../log/logger.js";
import { Archive } from "../models/Archive.js";
import { School } from "../models/School.js";
import { Registration } from "../models/Registration.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import mongoose from "mongoose";
const ObjectId = mongoose.Types.ObjectId;
import _ from "lodash";
import {
  ARCHIVE_BULK_LOCK_HELD,
  ARCHIVE_BULK_LOCK_UNAVAILABLE,
  FIELD_INVALID,
  FIELD_REQUIRED,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import {
  acquireArchiveBulkLock,
  ArchiveBulkLockError,
  readArchiveBulkLock,
  releaseArchiveBulkLock,
  renewArchiveBulkLock,
} from "../services/archiveBulkLock.js";

/**
 * @memberof APIs.ArchiveAPI
 * @function *common
 *
 * @param {Object} req
 * @param {Object} res
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 404    | ARCHIVE_NOT_FOUND | if archive is not found  |
 */

/**
 * @memberof APIs.ArchiveAPI
 * @function RArchiveByRegistration API
 * @description 기록 조회 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"GET"} req.method
 * @param {"/archives"} req.url
 *
 * @param {Object} req.query
 * @param {string} req.query.registration - ObjectId of registration
 * @param {string?} req.query.label - archive label
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object} res.archive
 * @param {string} res.archive._id
 * @param {string} res.archive.user - ObjectId of user
 * @param {Object} res.archive.data
 *
 */
export const findByRegistration = async (req, res) => {
  try {
    if (!("registration" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("registration") });
    }

    let { label, registration: rid } = req.query;

    const _Archive = Archive(req.user.academyId);

    /* teacher or student request for archive */
    if (label) {
      const studentRegistration = await Registration(
        req.user.academyId
      ).findById(rid);
      if (!studentRegistration) {
        return res
          .status(404)
          .send({ message: __NOT_FOUND("registration(student)") });
      }

      const school = await School(req.user.academyId).findById(
        studentRegistration.school
      );
      if (!school) {
        return res.status(404).send({ message: __NOT_FOUND("school") });
      }

      const formArchiveItem = _.find(
        school.formArchive,
        (fa) => fa.label === req.query.label
      );
      if (!formArchiveItem) {
        return res
          .status(404)
          .send({ message: __NOT_FOUND("formArchive_item") });
      }

      /* manager with authManager permission can access */
      if (
        isSchoolManager(req.user, studentRegistration.school) &&
        formArchiveItem?.authManager === "viewAndEdit"
      ) {
        /* manager: allowed */
      } else if (studentRegistration.user.equals(req.user._id)) {
        /* if it is student */
        if (
          formArchiveItem?.authStudent !== "view" &&
          formArchiveItem?.authStudent !== "viewAndEdit"
        ) {
          return res
            .status(403)
            .send({ message: PERMISSION_DENIED, description: "view" });
        }
      } else if (formArchiveItem.authTeacher === "viewAndEditStudents") {
        /* if it is teacher */
        const teacherRegistration = await Registration(
          req.user.academyId
        ).findOne({
          season: studentRegistration.season,
          user: req.user._id,
          role: "teacher",
        });
        if (!teacherRegistration)
          return res.status(403).send({
            message: PERMISSION_DENIED,
            description: "viewAndEditStudents",
          });
      } else if (formArchiveItem?.authTeacher === "viewAndEditMyStudents") {
        if (
          !studentRegistration.teacher?.equals(req.user._id) &&
          !studentRegistration.subTeacher?.equals(req.user._id)
        ) {
          return res.status(403).send({
            message: PERMISSION_DENIED,
            description: "viewAndEditMyStudents",
          });
        }
      } else {
        return res
          .status(403)
          .send({ message: PERMISSION_DENIED, description: "undefined" });
      }

      let archive = await Archive(req.user.academyId).findOne({
        school: studentRegistration.school,
        user: studentRegistration.user,
      });
      if (!archive) {
        archive = await _Archive.create({
          user: studentRegistration.user,
          userId: studentRegistration.userId,
          userName: studentRegistration.userName,
          school: studentRegistration.school,
          schoolId: studentRegistration.schoolId,
          schoolName: studentRegistration.schoolName,
        });
      }
      return res.status(200).send({
        archive: {
          _id: archive._id,
          user: archive.user,
          data: { [label]: archive.data?.[label] },
        },
      });
    }

    /* teacher or student(self) request for archive for docs */
    if (!ObjectId.isValid(rid)) return res.status(400).send();

    const studentRegistration = await Registration(req.user.academyId).findById(
      rid
    );
    if (!studentRegistration) {
      return res
        .status(404)
        .send({ message: __NOT_FOUND("registration(student)") });
    }

    const isOwnData = studentRegistration.user.equals(req.user._id);
    if (!isOwnData) {
      const teacherRegistration = await Registration(
        req.user.academyId
      ).findOne({
        season: studentRegistration.season,
        user: req.user._id,
        role: "teacher",
      });
      if (!teacherRegistration) {
        return res
          .status(404)
          .send({ message: __NOT_FOUND("registration(teacher)") });
      }
    }

    let archive = await _Archive.findOne({
      user: studentRegistration.user,
      school: studentRegistration.school,
    });
    if (!archive) {
      archive = await _Archive.create({
        user: studentRegistration.user,
        userId: studentRegistration.userId,
        userName: studentRegistration.userName,
        school: studentRegistration.school,
        schoolId: studentRegistration.schoolId,
        schoolName: studentRegistration.schoolName,
      });
    }

    return res.status(200).send({ archive });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.ArchiveAPI
 * @function UArchiveByRegistration API
 * @description 기록 수정 API
 * @version 2.0.0
 *
 * @param {Object} req
 *
 * @param {"PUT"} req.method
 * @param {"/archives/:_id"} req.url
 *
 * @param {Object} req.body
 * @param {string} req.body.registration - ObjectId of registration
 * @param {string} req.body.label
 * @param {Object[]} req.body.data
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object} res.archive
 * @param {string} res.archive._id
 * @param {string} res.archive.user - ObjectId of user
 * @param {Object} res.archive.data
 *
 */
export const updateByRegistration = async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params._id)) {
      return res.status(400).send({ message: FIELD_INVALID("_id") });
    }
    for (let field of ["label", "data", "registration"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const user = req.user;

    const archive = await Archive(user.academyId).findById(req.params._id);
    if (!archive) {
      return res.status(404).send({ message: __NOT_FOUND("archive") });
    }

    const school = await School(user.academyId).findById(archive.school);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const formArchiveItem = _.find(
      school.formArchive,
      (fa) => fa.label === req.body.label
    );
    if (!formArchiveItem) {
      return res.status(404).send({ message: __NOT_FOUND("formArchive_Item") });
    }

    /* check permission: manager with authManager permission can edit */
    if (
      isSchoolManager(user, archive.school) &&
      formArchiveItem?.authManager === "viewAndEdit"
    ) {
      /* manager: allowed */
    } else if (
      /* check if student is editing their own archive */
      formArchiveItem.authStudent === "viewAndEdit" &&
      archive.user.equals(user._id)
    ) {
      /* student self-edit: allowed */
    } else if (formArchiveItem.authTeacher === "viewAndEditStudents") {
      const studentRegistration = await Registration(user.academyId).findById(
        req.body.registration
      );

      if (!studentRegistration) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }

      const teacherRegistration = await Registration(user.academyId).findOne({
        season: studentRegistration.season,
        user: user._id,
        role: "teacher",
      });
      if (!teacherRegistration) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
    } else if (formArchiveItem.authTeacher === "viewAndEditMyStudents") {
      const studentRegistration = await Registration(user.academyId).findById(
        req.body.registration
      );

      if (!studentRegistration) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }

      if (
        !studentRegistration.teacher?.equals(user._id) &&
        !studentRegistration.subTeacher?.equals(user._id)
      ) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
    } else {
      return res.status(400).send({});
    }

    let bulkLock = null;
    try {
      bulkLock = await readArchiveBulkLock({
        academyId: user.academyId,
        schoolId: String(archive.school),
        label: req.body.label,
      });
    } catch (err) {
      if (err instanceof ArchiveBulkLockError) {
        return res
          .status(503)
          .send({ message: ARCHIVE_BULK_LOCK_UNAVAILABLE });
      }
      throw err;
    }
    if (bulkLock && bulkLock.userId !== String(user._id)) {
      return res.status(409).send({
        message: ARCHIVE_BULK_LOCK_HELD,
        holderName: bulkLock.userName,
        holderId: bulkLock.userId,
      });
    }

    archive.data = {
      ...archive.data,
      [req.body.label]: req.body.data,
    };

    await archive.save();
    return res.status(200).send({
      archive: {
        _id: archive._id,
        user: archive.user,
        data: {
          [req.body.label]: archive.data[req.body.label],
        },
      },
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * 잠금 API에서 학교와 양식을 확인하고, 학교 관리자의 수정 권한을 검사한다.
 * @param {Object} req
 * @param {unknown} schoolId
 * @param {unknown} label
 */
async function requireManagerForm(req, schoolId, label) {
  if (typeof schoolId !== "string" || !ObjectId.isValid(schoolId)) {
    return { error: { status: 400, message: FIELD_INVALID("school") } };
  }
  if (typeof label !== "string" || label.trim() === "") {
    return { error: { status: 400, message: FIELD_REQUIRED("label") } };
  }

  const school = await School(req.user.academyId).findById(schoolId);
  if (!school) {
    return { error: { status: 404, message: __NOT_FOUND("school") } };
  }

  const formArchiveItem = _.find(
    school.formArchive,
    (fa) => fa.label === label
  );
  if (!formArchiveItem) {
    return { error: { status: 404, message: __NOT_FOUND("formArchive_item") } };
  }
  if (
    !isSchoolManager(req.user, school._id) ||
    formArchiveItem.authManager !== "viewAndEdit"
  ) {
    return { error: { status: 403, message: PERMISSION_DENIED } };
  }

  return { school, label };
}

function sendBulkLockFailure(res, err) {
  if (err instanceof ArchiveBulkLockError) {
    return res.status(503).send({ message: ARCHIVE_BULK_LOCK_UNAVAILABLE });
  }
  logger.error(err?.message || String(err));
  return res.status(500).send({ message: "서버 오류가 발생했습니다." });
}

/**
 * @memberof APIs.ArchiveAPI
 * @function RArchiveBulkLock
 * @description 기록 양식 일괄 등록 잠금 조회
 */
export const readBulkLock = async (req, res) => {
  try {
    const schoolId = req.query.school;
    const label = req.query.label;
    if (typeof schoolId !== "string" || !ObjectId.isValid(schoolId)) {
      return res.status(400).send({ message: FIELD_INVALID("school") });
    }
    if (typeof label !== "string" || label.trim() === "") {
      return res.status(400).send({ message: FIELD_REQUIRED("label") });
    }

    const school = await School(req.user.academyId).findById(schoolId);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const lock = await readArchiveBulkLock({
      academyId: req.user.academyId,
      schoolId: String(school._id),
      label,
    });
    const isMine = Boolean(lock && lock.userId === String(req.user._id));
    return res.status(200).send({
      locked: Boolean(lock),
      holderName: lock?.userName || "",
      holderId: lock?.userId || "",
      isMine,
    });
  } catch (err) {
    return sendBulkLockFailure(res, err);
  }
};

/**
 * @memberof APIs.ArchiveAPI
 * @function CArchiveBulkLock
 * @description 기록 양식 일괄 등록 잠금 시작
 */
export const acquireBulkLock = async (req, res) => {
  try {
    const loaded = await requireManagerForm(
      req,
      req.body?.school,
      req.body?.label
    );
    if (loaded.error) {
      return res
        .status(loaded.error.status)
        .send({ message: loaded.error.message });
    }

    const result = await acquireArchiveBulkLock({
      academyId: req.user.academyId,
      schoolId: String(loaded.school._id),
      label: loaded.label,
      userId: req.user._id,
      userName: req.user.userName || req.user.userId || "",
    });
    if (!result.acquired) {
      return res.status(409).send({
        message: ARCHIVE_BULK_LOCK_HELD,
        holderName: result.holderName,
        holderId: result.holderId,
      });
    }
    return res.status(200).send({
      lockId: result.lockId,
      holderName: result.userName,
      holderId: result.userId,
    });
  } catch (err) {
    return sendBulkLockFailure(res, err);
  }
};

/**
 * @memberof APIs.ArchiveAPI
 * @function UArchiveBulkLock
 * @description 기록 양식 일괄 등록 잠금 연장
 */
export const renewBulkLock = async (req, res) => {
  try {
    const loaded = await requireManagerForm(
      req,
      req.body?.school,
      req.body?.label
    );
    if (loaded.error) {
      return res
        .status(loaded.error.status)
        .send({ message: loaded.error.message });
    }
    if (typeof req.body?.lockId !== "string" || req.body.lockId === "") {
      return res.status(400).send({ message: FIELD_REQUIRED("lockId") });
    }

    const result = await renewArchiveBulkLock({
      academyId: req.user.academyId,
      schoolId: String(loaded.school._id),
      label: loaded.label,
      userId: req.user._id,
      lockId: req.body.lockId,
    });
    if (!result.renewed) {
      return res.status(409).send({
        message: ARCHIVE_BULK_LOCK_HELD,
        holderName: result.holderName,
        holderId: result.holderId,
      });
    }
    return res.status(200).send({ lockId: result.lockId });
  } catch (err) {
    return sendBulkLockFailure(res, err);
  }
};

/**
 * @memberof APIs.ArchiveAPI
 * @function DArchiveBulkLock
 * @description 기록 양식 일괄 등록 잠금 해제. lockId가 다를 때는 지우지 않는다.
 */
export const releaseBulkLock = async (req, res) => {
  try {
    const schoolId = req.query.school || req.body?.school;
    const label = req.query.label || req.body?.label;
    const lockId = req.query.lockId || req.body?.lockId;
    const loaded = await requireManagerForm(req, schoolId, label);
    if (loaded.error) {
      return res
        .status(loaded.error.status)
        .send({ message: loaded.error.message });
    }
    if (typeof lockId !== "string" || lockId === "") {
      return res.status(400).send({ message: FIELD_REQUIRED("lockId") });
    }

    const result = await releaseArchiveBulkLock({
      academyId: req.user.academyId,
      schoolId: String(loaded.school._id),
      label: loaded.label,
      lockId,
    });
    return res.status(200).send({ released: result.released });
  } catch (err) {
    return sendBulkLockFailure(res, err);
  }
};
