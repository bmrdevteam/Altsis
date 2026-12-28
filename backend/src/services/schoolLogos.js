/**
 * 학교 로고(School.logo). 값은 공개 그림의 주소이고, 없으면 화면이 학교 이름 두 글자를 보인다.
 */
import { profileS3, profileBucket } from "../_s3/profileBucket.js";
import { logger } from "../log/logger.js";
import { School } from "../models/index.js";

/** 로고 파일의 자리. 용량 셈(academyStorage)의 「이미지」에 들어간다 */
export const schoolLogoPrefix = (academyId) => `original/${academyId}/schools/`;

/**
 * 학교를 고르는 목록이 로고를 함께 보이도록, 내 정보의 소속 학교마다 로고를 붙인다.
 * 소속은 계정에 복사해 둔 값이라 로고를 거기 저장하면 학교가 로고를 바꿀 때마다 모두 고쳐야 한다.
 * 로고를 읽지 못해도 로그인은 되어야 하므로 그때는 로고 없이 돌려준다.
 */
export const withSchoolLogos = async (academyId, user) => {
  const memberships = Array.isArray(user?.schools) ? user.schools : [];
  if (memberships.length === 0) return user;
  try {
    const schools = await School(academyId)
      .find({ _id: { $in: memberships.map(({ school }) => school) }, logo: { $gt: "" } })
      .select("logo")
      .lean();
    const logos = new Map(schools.map(({ _id, logo }) => [String(_id), logo]));
    return {
      ...user,
      schools: memberships.map((membership) => {
        const logo = logos.get(String(membership.school));
        return logo ? { ...membership, logo } : membership;
      }),
    };
  } catch (err) {
    logger.warn(`school logos lookup failed: ${err.message}`);
    return user;
  }
};

/** 바꾸거나 지운 로고의 파일을 지운다. 이 학원의 로고 자리에 있는 것만 지우고, 실패해도 저장은 그대로 둔다 */
export const deleteLogoFile = async (academyId, url) => {
  if (!url) return;
  try {
    const path = decodeURIComponent(new URL(url).pathname);
    const at = path.indexOf(schoolLogoPrefix(academyId));
    if (at < 0) return;
    await profileS3.deleteObject({ Bucket: profileBucket, Key: path.slice(at) }).promise();
  } catch (err) {
    logger.warn(`school logo delete failed: ${err.message}`);
  }
};
