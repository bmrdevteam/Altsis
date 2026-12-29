/**
 * 자료의 용량. 버전 기록(DriveVersion)의 크기 합이 곧 사용량이다. 숫자를 따로 세어 두지 않으므로 어긋나지 않는다.
 * 업로드 중인 것(pending)도 넣는다: 여러 파일을 한꺼번에 올려도 한도를 넘지 못한다.
 */
import mongoose from "mongoose";
import { DriveVersion, Registration, School, User } from "../../models/index.js";
import { isSchoolManager } from "../../utils/schoolManager.js";
import { DEFAULT_USER_BYTES, DriveError, USER_BYTES_RANGE, denied, invalid } from "./limits.js";

const toId = (value) => new mongoose.Types.ObjectId(String(value));
const USAGE_ROWS = 100;

/** 학교가 정한 한도. 정하지 않은 칸은 처음 값. */
export const limitsOf = (school) => ({
  teacher: school?.driveLimits?.teacher ?? DEFAULT_USER_BYTES.teacher,
  student: school?.driveLimits?.student ?? DEFAULT_USER_BYTES.student,
});

export const usedBytes = async (academyId, space) => {
  const [row] = await DriveVersion(academyId).aggregate([
    { $match: { spaceType: space.type, spaceId: toId(space.id) } },
    { $group: { _id: null, bytes: { $sum: "$size" } } },
  ]);
  return row?.bytes ?? 0;
};

/**
 * 그 자리에 쓸 수 있는 크기. 보드 자료는 자리의 한도가 없고 학원 한도(services/academyStorage.js)만 따른다.
 * 여러 학교에 속한 사람은 가장 넉넉한 학교의 값을 쓴다.
 * @returns {Promise<number|null>} 한도가 없으면 null
 */
export const limitBytes = async (academyId, space, user) => {
  if (space.type === "board") return null;
  const refs = (user.schools || []).map((row) => row.school);
  const [schools, teaches] = await Promise.all([
    School(academyId).find({ _id: { $in: refs } }).select("driveLimits").lean(),
    Registration(academyId).exists({ user: user._id, role: "teacher", isActivated: true }),
  ]);
  const role = teaches || user.auth === "admin" || refs.some((ref) => isSchoolManager(user, ref)) ? "teacher" : "student";
  return Math.max(...(schools.length ? schools : [null]).map((school) => limitsOf(school)[role]));
};

/** 잡아 둔 크기까지 넣어 한도를 넘었으면 막는다. 잡아 둔 뒤에 부른다. */
export const assertWithinLimit = async (academyId, space, user) => {
  const limit = await limitBytes(academyId, space, user);
  if (limit === null) return;
  if ((await usedBytes(academyId, space)) > limit) throw new DriveError(409, "DRIVE_USER_LIMIT");
};

const openSchool = async (ctx, schoolId) => {
  if (!mongoose.Types.ObjectId.isValid(String(schoolId || ""))) throw invalid("school");
  if (!isSchoolManager(ctx.user, schoolId)) throw denied();
  const school = await School(ctx.academyId).findById(schoolId).select("driveLimits schoolName").lean();
  if (!school) throw new DriveError(404, "SCHOOL_NOT_FOUND");
  return school;
};

/**
 * 학교 관리자 화면의 숫자: 한도와, 많이 쓰는 사람 순의 사용량. 파일 이름은 주지 않는다.
 */
export const schoolUsage = async (ctx, schoolId) => {
  const school = await openSchool(ctx, schoolId);
  const users = await User(ctx.academyId).find({ "schools.school": school._id }).select("userId userName").lean();
  const names = new Map(users.map((user) => [String(user._id), user]));
  const rows = await DriveVersion(ctx.academyId).aggregate([
    { $match: { spaceType: "user", spaceId: { $in: users.map((user) => user._id) } } },
    { $group: { _id: "$spaceId", bytes: { $sum: "$size" } } },
    { $sort: { bytes: -1, _id: 1 } },
  ]);
  return {
    limits: limitsOf(school),
    totalBytes: rows.reduce((sum, row) => sum + row.bytes, 0),
    people: rows.slice(0, USAGE_ROWS).map((row) => {
      const { userId, userName } = names.get(String(row._id));
      return { userId, userName, bytes: row.bytes };
    }),
  };
};

const isLimit = (value) => Number.isSafeInteger(value) && value >= USER_BYTES_RANGE.min && value <= USER_BYTES_RANGE.max;

/** 한도를 줄여 이미 넘은 사람이 생겨도 자료는 지우지 않는다. 새로 올리는 것만 막힌다. */
export const setSchoolLimits = async (ctx, schoolId, { teacher, student }) => {
  const school = await openSchool(ctx, schoolId);
  if (!isLimit(teacher)) throw invalid("teacher");
  if (!isLimit(student)) throw invalid("student");
  await School(ctx.academyId).updateOne({ _id: school._id }, { $set: { driveLimits: { teacher, student } } });
  return { limits: { teacher, student } };
};
