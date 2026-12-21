import { Registration, User } from "../models/index.js";
import { parentAccountFromRoles, toParentEntries } from "./parentAccess.js";
import {
  SeasonService,
  getSeasonSubRecord,
  hasPermission,
  removePermissionExcepted,
} from "./seasons.js";

export class RegistrationService {
  constructor(academyId) {
    this.academyId = academyId;
  }

  create = async ({
    season: seasonRecord,
    user: userRecord,
    role,
    teacher: teacherRecord,
    subTeacher: subTeacherRecord,
    grade,
    group,
    parents = [],
  }) => {
    /* 학부모는 수업 개설·수강신청·평가 권한을 받지 않는다 */
    if (role === "parent") {
      const registrationRecord = await Registration(this.academyId).create({
        ...getSeasonSubRecord(seasonRecord),
        user: userRecord._id,
        userId: userRecord.userId,
        userName: userRecord.userName,
        role,
      });
      return { registration: registrationRecord };
    }

    const permissionSyllabusV2 = hasPermission(
      "syllabus",
      seasonRecord,
      userRecord.userId,
      role
    );
    const permissionEnrollmentV2 = hasPermission(
      "enrollment",
      seasonRecord,
      userRecord.userId,
      role
    );
    const permissionEvaluationV2 = hasPermission(
      "evaluation",
      seasonRecord,
      userRecord.userId,
      role
    );

    const registrationRecord = await Registration(this.academyId).create({
      ...getSeasonSubRecord(seasonRecord),
      user: userRecord._id,
      userId: userRecord.userId,
      userName: userRecord.userName,
      role,
      teacher: teacherRecord._id,
      teacherId: teacherRecord.userId,
      teacherName: teacherRecord.userName,
      subTeacher: subTeacherRecord._id,
      subTeacherId: subTeacherRecord.userId,
      subTeacherName: subTeacherRecord.userName,
      grade,
      group,
      parents: role === "student" ? parents : [],
      permissionSyllabusV2,
      permissionEnrollmentV2,
      permissionEvaluationV2,
    });

    return { registration: registrationRecord };
  };

  /**
   * @param {ObjectId|string} registrationId - registration._id
   */
  findById = async (registrationId) => {
    const registrationRecord = await Registration(this.academyId).findById(
      registrationId
    );
    return { registration: registrationRecord };
  };

  /**
   * @param {ObjectId} seasonId - season._id
   * @param {ObjectId} uid - user._id
   */
  findBySeasonIdAndUID = async (seasonId, uid) => {
    const registrationRecord = await Registration(this.academyId).findOne({
      season: seasonId,
      user: uid,
    });
    return { registration: registrationRecord };
  };

  remove = async (registrationRecord) => {
    const seasonService = new SeasonService(this.academyId);

    const { season: seasonRecord } = await seasonService.findById(
      registrationRecord.season
    );
    if (seasonRecord) {
      await removePermissionExcepted(seasonRecord, registrationRecord.userId);
    }
    await registrationRecord.remove();
  };
}

export const updateRegistrationPermission = async (
  type,
  registrationRecord,
  isAllowed
) => {
  switch (type) {
    case "syllabus":
      registrationRecord.permissionSyllabusV2 = isAllowed;
      break;
    case "enrollment":
      registrationRecord.permissionEnrollmentV2 = isAllowed;
      break;
    case "evaluation":
      registrationRecord.permissionEvaluationV2 = isAllowed;
      break;
    default:
      return;
  }
  await registrationRecord.save();
};

/**
 * 학부모로 연결할 사용자들을 읽어 parents 항목으로 돌려준다.
 * @param {string} academyId
 * @param {string[]} userIds 검증된 ObjectId 문자열(services/parentAccess.normalizeParentIds)
 * @returns {Promise<Array<{user, userId, userName}>|null>} 없는 사용자가 섞여 있으면 null
 */
export const resolveParentEntries = async (academyId, userIds) => {
  if (userIds.length === 0) return [];
  const users = await User(academyId)
    .find({ _id: { $in: userIds } })
    .select("_id userId userName")
    .lean();
  if (users.length !== userIds.length) return null;
  const byId = new Map(users.map((user) => [String(user._id), user]));
  return toParentEntries(userIds.map((id) => byId.get(id)));
};

/**
 * 학기 등록에 맞춰 학부모 전용 계정 표시(User.isParent)를 맞춘다.
 * 학부모 등록만 있으면 전용 계정, 교사·학생 등록이 하나라도 있으면 아니다. 등록을 만들고·고치고·지운 뒤 부른다.
 * @param {string} academyId
 * @param {unknown} userId user._id
 */
export const syncParentAccountFlag = async (academyId, userId) => {
  const [user, registrations] = await Promise.all([
    User(academyId).findById(userId).select("isParent").lean(),
    Registration(academyId).find({ user: userId }).select("role").lean(),
  ]);
  if (!user) return;
  const next = parentAccountFromRoles(
    registrations.map((reg) => reg.role),
    user.isParent === true
  );
  if (next !== (user.isParent === true)) {
    await User(academyId).updateOne({ _id: userId }, { $set: { isParent: next } });
  }
};
