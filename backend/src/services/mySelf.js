/**
 * 내 정보(GET /users/current)에 함께 보내는 것.
 */
import { Registration } from "../models/index.js";
import { userForViewer } from "../utils/userVisibility.js";
import { findPublicAcademy } from "./academyPublic.js";
import { withSchoolLogos } from "./schoolLogos.js";

/**
 * 학원의 언어 설정은 화면이 학교와 함께 읽는다(RSchool의 academyFeatures).
 * 소속 학교가 없는 계정(플랫폼 소유자, 학교 배정 전)은 읽을 학교가 없어 언어를 고를 수 없었다. 그때만 여기서 싣는다.
 *
 * @param {object} user req.user
 * @returns {Promise<{ user: object, registrations: object[], academy?: object | null }>}
 */
export const readMySelf = async (user) => {
  const { academyId } = user;
  const [registrations, me, academy] = await Promise.all([
    Registration(academyId).find({ user: user._id, isActivated: true }).lean(),
    withSchoolLogos(academyId, userForViewer(user, user)),
    user.schools?.length > 0 ? undefined : findPublicAcademy(academyId),
  ]);
  return { user: me, registrations, academy };
};
