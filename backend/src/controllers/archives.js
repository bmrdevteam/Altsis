/**
 * ArchiveAPI namespace
 * @namespace APIs.ArchiveAPI
 * @see TArchive in {@link Models.Archive}
 */

import { logger } from "../log/logger.js";
import { isParentAccount, isParentOf } from "../services/parentAccess.js";
import { Archive } from "../models/Archive.js";
import { School } from "../models/School.js";
import { Registration } from "../models/Registration.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import {
  archiveTeacherViewPath,
  archiveViewableLabels,
  decideArchiveEdit,
  decideArchiveView,
  registrationOwnsArchive,
} from "../services/archiveAuthority.js";
import { foreignArchiveFileField } from "../services/archiveFileKey.js";
import { editableSection, invalidChange, withoutRowIds } from "../services/archiveMerge.js";
import { ARCHIVE_CONFLICT, ArchiveBusyError, findOrCreateArchive, saveArchiveItem } from "../services/archiveStore.js";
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
import { ArchiveBulkLockError, readArchiveBulkLock } from "../services/archiveBulkLock.js";
import { ARCHIVE_TEXT_TOO_LONG, overLimitCell } from "../services/archiveFieldLimit.js";
import { announceArchiveSaved } from "../services/archivePresence.js";
import { fail } from "../messages/sentences.js";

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
 * 기록 보기 판정에 쓰는 사실(decideArchiveView의 facts). 학기 교사 등록은 needTeacher(self)가 참일 때만 읽는다.
 */
const archiveViewFacts = async (user, studentRegistration, needTeacher) => {
  const self = studentRegistration.user.equals(user._id);
  const teacher = needTeacher(self)
    ? Boolean(
        await Registration(user.academyId).exists({
          season: studentRegistration.season,
          user: user._id,
          role: "teacher",
        })
      )
    : false;
  return {
    manager: isSchoolManager(user, studentRegistration.school),
    self,
    userId: user._id,
    studentReg: studentRegistration,
    teacher,
    parentAccount: isParentAccount(user),
  };
};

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

      /* 보기 판정은 services/archiveAuthority.decideArchiveView 하나로(쓰기 판정과 같은 순서) */
      const decision = decideArchiveView(
        formArchiveItem,
        await archiveViewFacts(
          req.user,
          studentRegistration,
          (self) => !self && archiveTeacherViewPath(formArchiveItem) === "all"
        )
      );
      if (!decision.ok) {
        return res.status(403).send({ message: PERMISSION_DENIED, description: decision.code });
      }

      const archive = await findOrCreateArchive(req.user.academyId, studentRegistration);
      return res.status(200).send({
        archive: {
          _id: archive._id,
          user: archive.user,
          data: { [label]: editableSection(formArchiveItem, archive.data?.[label]) },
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

    const school = await School(req.user.academyId)
      .findById(studentRegistration.school)
      .select("formArchive")
      .lean();
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }
    const facts = await archiveViewFacts(
      req.user,
      studentRegistration,
      (self) => !self
    );
    if (!facts.self && !facts.teacher && !isParentOf(studentRegistration, req.user._id)) {
      return res
        .status(404)
        .send({ message: __NOT_FOUND("registration(teacher)") });
    }

    const archive = await findOrCreateArchive(req.user.academyId, studentRegistration);

    /* 문서 출력도 화면과 같은 보기 권한: 이 사람이 볼 수 있는 항목만 보낸다 */
    const viewable = archiveViewableLabels(school.formArchive, facts);
    const data = archive.data ?? {};
    return res.status(200).send({
      archive: {
        _id: archive._id,
        user: archive.user,
        data: Object.fromEntries(
          Object.keys(data)
            .filter((label) => viewable.has(label))
            .map((label) => [label, withoutRowIds(data[label])])
        ),
      },
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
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
 * @param {Object?} req.body.changes - 바뀐 칸·더한 줄·지운 줄(services/archiveMerge.js)
 * @param {Object[]?} req.body.data - 항목 전체. changes를 모르는 옛 탭만 보낸다
 * @param {"excel"|"undo"|"alter"?} req.body.via - 어디서 고쳤는지(변경 이력에 남긴다)
 *
 * @param {Object} req.user
 *
 * @param {Object} res
 * @param {Object} res.archive
 * @param {string} res.archive._id
 * @param {string} res.archive.user - ObjectId of user
 * @param {Object} res.archive.data
 *
 * 같은 칸을 다른 사람이 먼저 다르게 저장했으면 저장하지 않고 409 ARCHIVE_CONFLICT와 conflicts를 보낸다.
 * 고친 글이 양식의 최대 바이트를 넘으면 저장하지 않고 400 ARCHIVE_TEXT_TOO_LONG과 field·maxBytes·bytes를 보낸다.
 */
export const updateByRegistration = async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params._id)) {
      return res.status(400).send({ message: FIELD_INVALID("_id") });
    }
    const { changes } = req.body;
    for (let field of ["label", changes ? "changes" : "data", "registration"]) {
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

    /* check permission: 화면과 Alter가 같은 판정(services/archiveAuthority.js, #1149) */
    const facts = {
      manager: isSchoolManager(user, archive.school),
      self:
        formArchiveItem.authStudent === "viewAndEdit" &&
        archive.user.equals(user._id),
      userId: user._id,
      parentAccount: isParentAccount(user),
    };
    let decision = decideArchiveEdit(formArchiveItem, facts);
    if (decision.pending) {
      // 본문 등록이 이 기록 학생의 것일 때만 교사 판정에 쓴다(registrationOwnsArchive).
      const studentReg = await Registration(user.academyId).findById(req.body.registration);
      facts.studentReg = registrationOwnsArchive(studentReg, archive) ? studentReg : null;
      if (facts.studentReg && decision.pending === "all") {
        facts.teacher = Boolean(
          await Registration(user.academyId).findOne({
            season: facts.studentReg.season,
            user: user._id,
            role: "teacher",
          })
        );
      }
      decision = decideArchiveEdit(formArchiveItem, facts);
    }
    if (!decision.ok) {
      return decision.status === 403
        ? res.status(403).send({ message: PERMISSION_DENIED })
        : res.status(400).send({});
    }

    const invalid =
      (changes ? invalidChange(formArchiveItem, changes) : null) ??
      foreignArchiveFileField(user.academyId, archive.data?.[req.body.label], req.body);
    if (invalid) return res.status(400).send({ message: FIELD_INVALID(invalid) });
    const tooLong = overLimitCell(formArchiveItem, archive.data?.[req.body.label], req.body);
    if (tooLong) return res.status(400).send({ message: ARCHIVE_TEXT_TOO_LONG, ...tooLong });

    let bulkLock = null;
    try {
      bulkLock = await readArchiveBulkLock({
        academyId: user.academyId,
        schoolId: String(archive.school),
        label: req.body.label,
      });
    } catch (err) {
      if (err instanceof ArchiveBulkLockError) {
        return res.status(503).send({ message: ARCHIVE_BULK_LOCK_UNAVAILABLE });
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

    const { archive: saved, conflicts } = await saveArchiveItem({
      academyId: user.academyId,
      archive,
      item: formArchiveItem,
      changes,
      data: req.body.data,
      by: { user, via: req.body.via },
    });
    if (!saved) return res.status(404).send({ message: __NOT_FOUND("archive") });
    if (conflicts.length) return res.status(409).send({ message: ARCHIVE_CONFLICT, conflicts });
    announceArchiveSaved({ user, school: archive.school, label: req.body.label, archive: saved._id });
    return res.status(200).send({
      archive: {
        _id: saved._id,
        user: saved.user,
        data: { [req.body.label]: editableSection(formArchiveItem, saved.data[req.body.label]) },
      },
    });
  } catch (err) {
    if (err instanceof ArchiveBusyError) return res.status(503).send({ message: err.message });
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
