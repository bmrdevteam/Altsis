/**
 * 지금 접속해도 되는 계정·학원인지 정하는 한곳.
 *
 * 로그인할 때 한 번 본 상태는 그 뒤에 바뀔 수 있다. 그래서 이미 가진 것(세션, 토큰, 열린 소켓, 예약)으로
 * 계정을 되살리는 길은 모두 User를 바로 찾지 않고 여기서 찾는다.
 *  - 세션(_passport/index.js)과 열린 소켓(utils/webSocket.js): restoreSessionAccount
 *  - 개인 접근 토큰·외부 AI 앱 연결(alterAccessTokens.js·alterOAuthGrants.js), 예약 실행(alterScheduleContext.js):
 *    findActiveAccount. 학원이 꺼졌는지는 resolveMcpAccess와 예약 실행기가 부를 때마다 본다.
 *  - 로그인 없이 여는 공유 주소(publicToken.js): isAcademyOpen
 */
import { Academy, User } from "../models/index.js";
import { hasAcademyConnection } from "../_database/mongodb/index.js";
import { sessionMatchesUser } from "../utils/authVersion.js";
import { settleParentAccount } from "./parentAccounts.js";
import { ROOT_ACADEMY_ID } from "../utils/ownerBootstrap.js";

/** 활성 계정이면 academyId를 채우고 학부모 전용 표시를 등록에 맞춘 사용자 문서, 지웠거나 비활성이거나 학원 DB가 없으면 null. */
export const findActiveAccount = async (academyId, userId) => {
  if (!hasAcademyConnection(academyId)) return null;
  const user = await User(academyId).findById(userId);
  if (!user || user.isActive === false) return null;
  user.academyId = academyId;
  await settleParentAccount(academyId, user);
  return user;
};

/** 켜져 있는 학원인지. 소유자의 root는 끌 수 있는 학원이 아니라 늘 열려 있다(꺼진 학원을 다시 켜는 길). */
export const isAcademyOpen = async (academyId) => {
  if (academyId === ROOT_ACADEMY_ID) return true;
  const academy = await Academy.findOne({ academyId }).select("isActivated").lean();
  return Boolean(academy) && academy.isActivated !== false;
};

/**
 * 세션에 적힌 값(_passport의 serializeUser)으로 계정을 되살린다.
 * 학원이 꺼졌거나, 계정이 비활성이거나, 비밀번호가 바뀌기 전에 연 세션이면 null.
 */
export const restoreSessionAccount = async ({ _id, academyId, authVersion } = {}) => {
  const [open, user] = await Promise.all([isAcademyOpen(academyId), findActiveAccount(academyId, _id)]);
  return open && user && sessionMatchesUser(authVersion, user) ? user : null;
};
