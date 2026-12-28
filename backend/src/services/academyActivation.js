/**
 * 학원 활성화·비활성화. 끄면 새 로그인은 loginChecks가, 이미 로그인한 사람의 다음 요청은 accountAccess가 막고,
 * 열려 있는 소켓은 여기서 바로 끊는다. 소유자(root)는 끊기지 않아 다시 켤 수 있다.
 */
import { Academy } from "../models/index.js";
import { sweepSessionSockets } from "../utils/sessionSockets.js";

/** @returns {Promise<object|null>} 바꾼 학원 문서. 없으면 null */
export const setAcademyActivated = async (academyId, activated) => {
  const academy = await Academy.findOne({ academyId });
  if (!academy) return null;
  academy.isActivated = activated;
  await academy.save({ validateModifiedOnly: true });
  if (!activated) sweepSessionSockets();
  return academy;
};
