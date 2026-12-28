/**
 * 학기에 등록되지 않은 사람이 그 학교에서 AI를 쓸 때의 역할. 학기를 시작하지 않고 일정과 보드만 쓰는 학교를 위한 규칙이다.
 *
 *  1. 학부모 전용 계정은 쓰지 않는다.
 *  2. 이 학교 학기에 등록된 적이 있으면 그 학기의 역할과 규칙(학생 모드, 지난 학기는 읽기만)을 따른다. 여기로 돌아 들어올 수 없다.
 *  3. 학교 관리자는 교사와 같은 권한 설정을 따른다(teacher).
 *  4. 그 밖의 구성원은 활성 학기가 없는 학교에서만 member다. 학기를 운영하는 학교에서는 등록이 곧 역할이라,
 *     아직 등록하지 않은 학생이 구성원으로 들어오지 않게 한다. member는 학교가 따로 허용해야 쓴다(aiConfig.permission.member).
 */
import { Registration, Season } from "../models/index.js";
import { findSchoolMembership, isSchoolManager } from "../utils/schoolManager.js";
import { isAiRoleAllowed } from "./aiPermission.js";
import { isParentAccount } from "./parentAccess.js";

const refuse = (status, code, message) => Object.assign(new Error(message), { status, code });

const denied = () => refuse(403, "PERMISSION_DENIED", "권한이 없습니다.");

/**
 * @param {string} academyId
 * @param {object} user
 * @param {{ _id: unknown }} school
 * @param {{ hasRegistration?: () => Promise<boolean>, hasActiveSeason?: () => Promise<boolean> }} [deps]
 * @returns {Promise<"teacher"|"member">} 쓸 수 없으면 status·code가 있는 오류를 던진다
 */
export const roleWithoutSeason = async (academyId, user, school, deps = {}) => {
  if (!school?._id || !user?._id || isParentAccount(user)) throw denied();
  const registered = deps.hasRegistration
    ? await deps.hasRegistration()
    : await Registration(academyId).exists({ user: user._id, school: school._id });
  if (registered) {
    throw refuse(403, "PERMISSION_DENIED", "이 학교에 등록된 학기가 있어 그 학기에서만 AI를 쓸 수 있습니다.");
  }
  if (isSchoolManager(user, school._id)) return "teacher";
  if (!findSchoolMembership(user, school._id)) throw denied();
  const running = deps.hasActiveSeason
    ? await deps.hasActiveSeason()
    : await Season(academyId).exists({ school: school._id, isActivated: true });
  if (running) throw denied();
  return "member";
};

/**
 * 학교 응답에 싣는 값: 이 사람이 이 학교에서 학기 없이 Alter를 열 수 있으면 그 역할, 아니면 "".
 * 화면은 이 값만 본다(등록·활성 학기를 화면이 따로 세지 않는다). 여는 요청은 입구가 다시 확인한다.
 */
export const aiRoleWithoutSeason = async (academyId, user, school, deps) => {
  try {
    const role = await roleWithoutSeason(academyId, user, school, deps);
    return isAiRoleAllowed(school, null, role, user) ? role : "";
  } catch (err) {
    if (!err.status) throw err;
    return "";
  }
};
