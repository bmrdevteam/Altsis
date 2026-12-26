/**
 * 기록 양식 일괄 등록 잠금 API(GET·POST·PUT·DELETE /archives/bulk-lock). 잠금 자체는 services/archiveBulkLock.js에 있다.
 */

import _ from "lodash";
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { School } from "../models/School.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import {
  ARCHIVE_BULK_LOCK_HELD,
  ARCHIVE_BULK_LOCK_UNAVAILABLE,
  FIELD_INVALID,
  FIELD_REQUIRED,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import {
  acquireArchiveBulkLock,
  ArchiveBulkLockError,
  readArchiveBulkLock,
  releaseArchiveBulkLock,
  renewArchiveBulkLock,
} from "../services/archiveBulkLock.js";

const ObjectId = mongoose.Types.ObjectId;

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
  return fail(res, 500, "serverError");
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
