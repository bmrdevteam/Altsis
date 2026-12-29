/**
 * 학생 기록 변경 이력 API
 * @see TArchiveHistory in {@link Models.ArchiveHistory}
 */

import _ from "lodash";
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { Archive } from "../models/Archive.js";
import { Registration } from "../models/Registration.js";
import { School } from "../models/School.js";
import { FIELD_INVALID, FIELD_REQUIRED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { decideArchiveEdit } from "../services/archiveAuthority.js";
import { listArchiveHistory } from "../services/archiveHistory.js";
import { isSchoolManager } from "../utils/schoolManager.js";

const { ObjectId } = mongoose.Types;
const REGISTRATIONS_MAX = 1000;
const idText = (value) => String(value ?? "");

/** 이 학생들 가운데 내가 이 항목을 고칠 수 있는 등록. 지운 글까지 보이므로 보기 권한만으로는 부족하고, 학생 본인도 뺀다. */
const editableRegistrations = async (user, item, regs) => {
  const seasonIds = _.uniq(regs.map((reg) => idText(reg.season)));
  const taught = new Set(
    (await Registration(user.academyId).find({ season: { $in: seasonIds }, user: user._id, role: "teacher" }).select("season").lean()).map(
      (reg) => idText(reg.season)
    )
  );
  return regs.filter(
    (reg) =>
      decideArchiveEdit(item, {
        manager: isSchoolManager(user, reg.school),
        self: false,
        userId: user._id,
        studentReg: reg,
        teacher: taught.has(idText(reg.season)),
      }).ok
  );
};

/**
 * @memberof APIs.ArchiveAPI
 * @function RArchiveHistory API
 * @description 기록 변경 이력 조회 API. 고른 학생이 많아 등록 목록을 본문으로 받는다.
 *
 * @param {"POST"} req.method
 * @param {"/archives/history/search"} req.url
 *
 * @param {Object} req.body
 * @param {string[]} req.body.registrations - 학생 등록 _id (한 학교)
 * @param {string} req.body.label - 기록 항목 이름
 * @param {string?} req.body.rowId - 이 줄의 이력만
 * @param {string?} req.body.before - 이 시각보다 앞선 것만(다음 쪽)
 *
 * @param {Object[]} res.history - 새것부터
 * @param {boolean} res.more - 더 있는지
 */
export const findHistory = async (req, res) => {
  try {
    const { registrations, label, rowId, before } = req.body ?? {};
    if (!Array.isArray(registrations) || registrations.length > REGISTRATIONS_MAX || !registrations.every((id) => typeof id === "string" && ObjectId.isValid(id))) {
      return res.status(400).send({ message: FIELD_INVALID("registrations") });
    }
    if (typeof label !== "string" || !label) return res.status(400).send({ message: FIELD_REQUIRED("label") });
    if (rowId !== undefined && typeof rowId !== "string") return res.status(400).send({ message: FIELD_INVALID("rowId") });
    const until = before === undefined ? undefined : new Date(before);
    if (until && Number.isNaN(until.getTime())) return res.status(400).send({ message: FIELD_INVALID("before") });
    if (!registrations.length) return res.status(200).send({ history: [], more: false });

    const { academyId } = req.user;
    const regs = await Registration(academyId)
      .find({ _id: { $in: registrations }, role: "student" })
      .select("school season user teacher subTeacher")
      .lean();
    const schools = _.uniq(regs.map((reg) => idText(reg.school)));
    if (schools.length !== 1) return res.status(400).send({ message: FIELD_INVALID("registrations") });
    const school = await School(academyId).findById(schools[0]).select("formArchive").lean();
    const item = _.find(school?.formArchive, { label });
    if (!item) return res.status(404).send({ message: __NOT_FOUND("formArchive_item") });

    const mine = await editableRegistrations(req.user, item, regs);
    if (!mine.length) return res.status(200).send({ history: [], more: false });
    const archives = await Archive(academyId)
      .find({ school: school._id, user: { $in: mine.map((reg) => reg.user) } })
      .select({ _id: 1 })
      .lean();
    return res.status(200).send(
      await listArchiveHistory({ academyId, archives: archives.map((one) => one._id), label, rowId, before: until })
    );
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
