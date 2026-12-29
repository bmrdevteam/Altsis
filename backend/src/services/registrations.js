import { Registration, Season, User } from "../models/index.js";
import { parentAccountFromRoles, toParentEntries } from "./parentAccess.js";
import {
  SeasonService,
  getSeasonSubRecord,
  hasPermission,
  removePermissionExcepted,
} from "./seasons.js";

/**
 * 등록 하나가 가질 수업 개설·수강신청·평가 권한. 학기의 역할별 값과 사람별 예외에서 나온다.
 * 등록을 새로 만들거나 역할을 바꾸는 곳은 모두 이 함수를 쓴다. 빠뜨리면 교사인데 아무 권한이 없거나,
 * 학생이 되었는데 교사 권한이 남는다. 학부모는 어떤 권한도 받지 않는다.
 */
export const registrationPermissions = (seasonRecord, userId, role) => {
  const can = (type) => role !== "parent" && Boolean(hasPermission(type, seasonRecord, userId, role));
  return {
    permissionSyllabusV2: can("syllabus"),
    permissionEnrollmentV2: can("enrollment"),
    permissionEvaluationV2: can("evaluation"),
  };
};

const COPIED = ["school", "schoolId", "schoolName", "user", "userId", "userName", "role", "grade", "group", "teacher", "teacherId", "teacherName", "subTeacher", "subTeacherId", "subTeacherName", "parents"];

/** 다른 학기의 등록을 season에 옮길 값. 사람과 담임은 그대로, 권한과 학기 정보는 받는 학기의 것이다. */
export const registrationCopyFor = (season, reg) => ({
  ...Object.fromEntries(COPIED.map((key) => [key, reg[key]])),
  ...registrationPermissions(season, reg.userId, reg.role),
  ...season.getSubdocument(),
});

/** 등록의 역할을 바꾼다(저장은 부르는 쪽). 역할이 정말 바뀌면 권한도 그 학기 설정에서 다시 정한다. */
export const changeRegistrationRole = async (academyId, registration, role) => {
  if (registration.role !== role) {
    const season = await Season(academyId).findById(registration.season);
    if (season) Object.assign(registration, registrationPermissions(season, registration.userId, role));
  }
  registration.role = role;
};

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
      ...registrationPermissions(seasonRecord, userRecord.userId, role),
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
    User(academyId).findById(userId).select("isParent auth schools").lean(),
    Registration(academyId).find({ user: userId }).select("role").lean(),
  ]);
  if (!user) return;
  const next = parentAccountFromRoles(
    registrations.map((reg) => reg.role),
    user
  );
  if (next !== (user.isParent === true)) {
    await User(academyId).updateOne({ _id: userId }, { $set: { isParent: next } });
  }
};
